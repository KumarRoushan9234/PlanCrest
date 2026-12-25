import { attachmentFields, deleteFileIfUnused } from "../utils/storage.js";
import { canOpenFile } from "../utils/fileAccess.js";
import Task from "../models/task.js";
import ActivityLog from "../models/activityLog.js";
import { isScopeAdmin } from "../middlewares/resourceAccess.js";
import { createTaskRecord, findDefaultColumn } from "../utils/taskFactory.js";
import { withTaskExtras } from "../utils/taskQueries.js";
import { TASK_STATUSES, applyStatus, blockedResponse } from "../utils/taskStatus.js";
import { assignPerson, notifyComment } from "../utils/taskPeople.js";
import { HttpError } from "../utils/workspaceAccess.js";
import TaskAssignment from "../models/taskAssignment.js";
import Subtask from "../models/subtask.js";
import Label from "../models/label.js";
import Column from "../models/column.js";
import Comment from "../models/comment.js";
import Attachment from "../models/attachment.js";
import { createTaskNotification } from "../utils/notificationHelpers.js";
import { updateLastSelectedTask } from "../utils/lastSelected.js";
import { logTaskActivity } from "../utils/activityLogger.js";
import { runAutomations, spawnRecurrence } from "../utils/automationEngine.js";

const PRIORITIES = ["low", "medium", "high"];

const fail = (res, error, fallback) => {
  if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
  if (error.name === "ValidationError" || error.name === "CastError") return res.status(400).json({ error: "Some of those values aren't valid" });
  console.error(fallback, error);
  return res.status(500).json({ error: fallback });
};

/** Columns and labels are chosen by ID, so check they belong to the task's project. */
const assertInProject = async (Model, ids, projectId, name) => {
  const found = await Model.countDocuments({ _id: { $in: ids }, project: projectId });
  if (found !== new Set(ids.map(String)).size) throw new HttpError(400, `${name} not found in this project`);
};

/** Follow-up work after the response is decided. Runs in order because each step saves the task. */
const afterTaskChange = async (task, events, userId) => {
  for (const event of events) await runAutomations(task._id, event, userId);
  if (events.some((event) => event.type === "status_changed" && event.value === "done")) await spawnRecurrence(task._id, userId);
};

const notifyStatusChange = async ({ task, status, userId, project }) => {
  const assignments = await TaskAssignment.find({ task: task._id, status: "active" }).select("user").lean();
  await Promise.all(
    assignments
      .filter((a) => String(a.user) !== String(userId))
      .map((a) =>
        createTaskNotification({
          task,
          recipient: a.user,
          sender: userId,
          type: status === "done" ? "task_completed" : "task_updated",
          workspace: project.workspace?._id ?? project.workspace,
          project: project._id,
          title: `${task.title} moved to ${status.replace("_", " ")}`,
        })
      )
  ).catch((error) => console.error("Couldn't notify assignees:", error.message));
};

/**
 * Create a new task
 */
export const createTask = async (req, res) => {
  try {
    const {
      title,
      description,
      boardId,
      columnId,
      priority,
      status,
      dueDate,
      startDate,
      estimatedTime,
      assignees,
      labels,
    } = req.body;
    const { projectId } = req.params;
    const userId = req.auth._id;
    const project = req.project; // Already fetched by middleware

    // Validation
    if (!title?.trim()) {
      return res.status(400).json({ error: "Title is required" });
    }

    if (labels?.length) await assertInProject(Label, labels, projectId, "Label");

    // Use the requested column, or the project board's "To Do" column by default
    const column = columnId ? await Column.findById(columnId) : await findDefaultColumn(projectId);
    if (!column || column.project?.toString() !== projectId.toString()) {
      return res.status(404).json({ error: "Column not found" });
    }

    const task = await createTaskRecord({
      project,
      column,
      userId,
      title,
      description,
      priority,
      status,
      dueDate,
      startDate,
      estimatedTime,
      labels,
      boardId,
    });
    logTaskActivity({ task, actorId: userId, action: "created" });

    for (const assigneeId of new Set(assignees || [])) {
      await assignPerson({ task, assigneeId, actorId: userId });
    }

    // Update user's last selected task
    await updateLastSelectedTask(userId, {
      id: task._id,
      title: task.title,
      projectId: projectId,
      workspaceId: project.workspace._id ?? project.workspace,
    });

    // Populate task data for response
    await task.populate([
      { path: "createdBy", select: "name email avatar" },
      { path: "labels" },
    ]);

    runAutomations(task._id, { type: "task_created" }, userId);
    res.status(201).json({
      success: true,
      message: "Task created successfully",
      data: task,
    });
  } catch (error) {
    fail(res, error, "Failed to create task");
  }
};

/**
 * Get all tasks in a project
 */
export const getProjectTasks = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { boardId, columnId, status, priority, assignee } = req.query;

    // Build filter
    const filter = { project: projectId, isArchived: false };
    if (boardId) filter.board = boardId;
    if (columnId) filter.column = columnId;
    if (status) filter.status = status;
    if (priority) filter.priority = priority;

    let tasks = await Task.find(filter)
      .populate("createdBy", "name email avatar")
      .populate("column", "name color")
      .populate("labels")
      .sort({ position: 1, createdAt: -1 });

    // Filter by assignee if provided
    if (assignee) {
      const taskIds = tasks.map(t => t._id);
      const assignments = await TaskAssignment.find({
        task: { $in: taskIds },
        user: assignee,
        status: "active",
      });
      const assignedTaskIds = new Set(assignments.map(a => a.task.toString()));
      tasks = tasks.filter(t => assignedTaskIds.has(t._id.toString()));
    }

    res.json({
      success: true,
      message: "Tasks fetched successfully",
      data: await withTaskExtras(tasks),
    });
  } catch (error) {
    console.error("Error fetching tasks:", error);
    res.status(500).json({ error: "Failed to fetch tasks" });
  }
};

/**
 * Get task details
 */
export const getTask = async (req, res) => {
  try {
    const { taskId } = req.params;

    const task = await Task.findById(taskId)
      .populate("project", "name key workspace")
      .populate("board", "name")
      .populate("column", "name color")
      .populate("createdBy", "name email avatar")
      .populate("lastEditedBy", "name email avatar")
      .populate("labels")
      .populate("linkedDocs");

    if (!task) {
      return res.status(404).json({ error: "Task not found" });
    }

    // Get assignments
    const assignments = await TaskAssignment.find({
      task: taskId,
      status: "active",
    }).populate("user", "name email avatar");

    // Get subtasks
    const subtasks = await Subtask.find({
      task: taskId,
    })
      .populate("assignee", "name email avatar")
      .populate("createdBy", "name email avatar")
      .populate("completedBy", "name email avatar")
      .sort({ position: 1 });

    // Update user's last selected task
    await updateLastSelectedTask(req.auth._id, {
      id: task._id,
      title: task.title,
      projectId: task.project._id,
      workspaceId: task.project.workspace,
    });

    res.json({
      success: true,
      message: "Task fetched successfully",
      data: {
        ...task.toObject(),
        assignments,
        subtasks,
      },
    });
  } catch (error) {
    console.error("Error fetching task:", error);
    res.status(500).json({ error: "Failed to fetch task" });
  }
};

/**
 * Update task
 */
export const updateTask = async (req, res) => {
  try {
    const { taskId } = req.params;
    const {
      title,
      description,
      column,
      priority,
      status,
      dueDate,
      startDate,
      estimatedTime,
      labels,
    } = req.body;
    const userId = req.auth._id;

    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({ error: "Task not found" });
    }

    if (priority && !PRIORITIES.includes(priority)) return res.status(400).json({ error: "Priority must be low, medium or high" });
    if (status && !TASK_STATUSES.includes(status)) return res.status(400).json({ error: "Invalid status" });
    if (column) await assertInProject(Column, [column], task.project, "Column");
    if (labels?.length) await assertInProject(Label, labels, task.project, "Label");

    const events = [];
    if (priority && priority !== task.priority) events.push({ type: "priority_changed", value: priority });
    if (status && status !== task.status) events.push({ type: "status_changed", value: status });

    if (status) {
      const blockers = await applyStatus(task, status, { force: req.body.force === true });
      if (blockers.length) return res.status(409).json(blockedResponse(blockers));
    }
    if (title) task.title = title;
    if (description !== undefined) task.description = description;
    if (column) task.column = column;
    if (priority) task.priority = priority;
    if (dueDate !== undefined) task.dueDate = dueDate;
    if (startDate !== undefined) task.startDate = startDate;
    if (estimatedTime !== undefined) task.estimatedTime = estimatedTime ?? undefined;
    if (labels) task.labels = labels;
    task.lastEditedBy = userId;
    await task.save();
    afterTaskChange(task, events, userId);
    if (status && events.some((event) => event.type === "status_changed")) {
      notifyStatusChange({ task, status, userId, project: req.project });
    }

    await task.populate([
      { path: "createdBy", select: "name email avatar" },
      { path: "column", select: "name color" },
      { path: "labels" },
    ]);

    logTaskActivity({ task, actorId: userId, action: "updated", changes: { fields: Object.keys(req.body || {}) } });
    res.json({
      success: true,
      message: "Task updated successfully",
      data: task,
    });
  } catch (error) {
    fail(res, error, "Failed to update task");
  }
};

/**
 * Update task position (for drag & drop)
 */
export const updateTaskPosition = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { position, columnId } = req.body;

    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({ error: "Task not found" });
    }

    if (position !== undefined) task.position = position;
    if (columnId) {
      await assertInProject(Column, [columnId], task.project, "Column");
      task.column = columnId;
    }

    await task.save();

    res.json({
      success: true,
      message: "Task position updated successfully",
      data: { position, column: columnId },
    });
  } catch (error) {
    fail(res, error, "Failed to update task position");
  }
};

/**
 * Delete task (archive)
 */
export const deleteTask = async (req, res) => {
  try {
    const { taskId } = req.params;

    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({ error: "Task not found" });
    }

    task.isArchived = true;
    task.archivedAt = new Date();
    await task.save();

    logTaskActivity({ task, actorId: req.auth._id, action: "archived" });
    res.json({
      success: true,
      message: "Task archived successfully",
    });
  } catch (error) {
    console.error("Error deleting task:", error);
    res.status(500).json({ error: "Failed to delete task" });
  }
};

/**
 * Activity timeline for one task
 * GET /api/tasks/:taskId/activity
 */
export const getTaskActivity = async (req, res) => {
  try {
    const items = await ActivityLog.find({ target: req.params.taskId, targetType: "Task" })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate("actor", "name email avatar")
      .lean();
    res.json({ success: true, data: items });
  } catch (error) {
    console.error("Error fetching task activity:", error);
    res.status(500).json({ error: "Failed to fetch task activity" });
  }
};

/**
 * Assign user to task
 */
export const assignTask = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { userId: assigneeId, role } = req.body;
    const userId = req.auth._id;

    if (!assigneeId) {
      return res.status(400).json({ error: "User ID is required" });
    }

    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({ error: "Task not found" });
    }

    const assignment = await assignPerson({ task, assigneeId, actorId: userId, role });

    logTaskActivity({ task, actorId: userId, action: "assigned", metadata: { assignee: assignment.user?.name } });
    runAutomations(task._id, { type: "task_assigned" }, userId);
    res.status(201).json({
      success: true,
      message: "Task assigned successfully",
      data: assignment,
    });
  } catch (error) {
    fail(res, error, "Failed to assign task");
  }
};

/**
 * Get task assignments
 */
export const getTaskAssignments = async (req, res) => {
  try {
    const { taskId } = req.params;

    const assignments = await TaskAssignment.find({
      task: taskId,
      status: "active",
    }).populate("user", "name email avatar");

    res.json({
      success: true,
      message: "Task assignments fetched successfully",
      data: assignments,
    });
  } catch (error) {
    console.error("Error fetching task assignments:", error);
    res.status(500).json({ error: "Failed to fetch task assignments" });
  }
};

/**
 * Unassign user from task
 */
export const unassignTask = async (req, res) => {
  try {
    const { assignmentId } = req.params;

    const assignment = await TaskAssignment.findById(assignmentId);
    if (!assignment) {
      return res.status(404).json({ error: "Assignment not found" });
    }

    assignment.status = "removed";
    await assignment.save();

    res.json({
      success: true,
      message: "Task unassigned successfully",
    });
  } catch (error) {
    console.error("Error unassigning task:", error);
    res.status(500).json({ error: "Failed to unassign task" });
  }
};

/**
 * Create subtask
 */
export const createSubtask = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { title, description, assignee, dueDate, priority } = req.body;
    const userId = req.auth._id;

    if (!title) {
      return res.status(400).json({ error: "Subtask title is required" });
    }

    // Get max position
    const lastSubtask = await Subtask.findOne({ task: taskId }).sort({ position: -1 });
    const position = lastSubtask ? lastSubtask.position + 1 : 0;

    const subtask = new Subtask({
      task: taskId,
      title,
      description,
      assignee,
      dueDate,
      priority: priority || "medium",
      position,
      createdBy: userId,
    });

    await subtask.save();

    // Populate all relevant fields
    await subtask.populate([
      { path: "assignee", select: "name email avatar" },
      { path: "createdBy", select: "name email avatar" },
      { path: "completedBy", select: "name email avatar" },
    ]);

    res.status(201).json({
      success: true,
      message: "Subtask created successfully",
      data: subtask,
    });
  } catch (error) {
    console.error("Error creating subtask:", error);
    res.status(500).json({ error: "Failed to create subtask" });
  }
};

/**
 * Update subtask
 */
export const updateSubtask = async (req, res) => {
  try {
    const { subtaskId } = req.params;
    const { title, description, isCompleted, assignee, dueDate, priority } = req.body;
    const userId = req.auth._id;

    const subtask = await Subtask.findById(subtaskId);
    if (!subtask) {
      return res.status(404).json({ error: "Subtask not found" });
    }

    // Update fields
    if (title) subtask.title = title;
    if (description !== undefined) subtask.description = description;
    if (assignee !== undefined) subtask.assignee = assignee;
    if (dueDate !== undefined) subtask.dueDate = dueDate;
    if (priority !== undefined) subtask.priority = priority;
    
    if (isCompleted !== undefined) {
      subtask.isCompleted = isCompleted;
      if (isCompleted) {
        subtask.completedAt = new Date();
        subtask.completedBy = userId;
      } else {
        subtask.completedAt = null;
        subtask.completedBy = null;
      }
    }

    await subtask.save();

    // Populate all relevant fields
    await subtask.populate([
      { path: "assignee", select: "name email avatar" },
      { path: "createdBy", select: "name email avatar" },
      { path: "completedBy", select: "name email avatar" },
    ]);

    res.json({
      success: true,
      message: "Subtask updated successfully",
      data: subtask,
    });
  } catch (error) {
    console.error("Error updating subtask:", error);
    res.status(500).json({ error: "Failed to update subtask" });
  }
};

/**
 * Delete subtask
 */
export const deleteSubtask = async (req, res) => {
  try {
    const { subtaskId } = req.params;

    const subtask = await Subtask.findById(subtaskId);
    if (!subtask) {
      return res.status(404).json({ error: "Subtask not found" });
    }

    await Subtask.deleteOne({ _id: subtaskId });

    res.json({
      success: true,
      message: "Subtask deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting subtask:", error);
    res.status(500).json({ error: "Failed to delete subtask" });
  }
};

/**
 * Create label
 */
export const createLabel = async (req, res) => {
  try {
    const { name, color, description } = req.body;
    const { projectId } = req.params;
    const userId = req.auth._id;

    if (!name || !color) {
      return res.status(400).json({ error: "Label name and color are required" });
    }

    // Check if label already exists
    const existingLabel = await Label.findOne({
      project: projectId,
      name: name,
    });

    if (existingLabel) {
      return res.status(400).json({ error: "Label with this name already exists" });
    }

    const label = new Label({
      name,
      color,
      description,
      project: projectId,
      createdBy: userId,
    });

    await label.save();

    res.status(201).json({
      success: true,
      message: "Label created successfully",
      data: label,
    });
  } catch (error) {
    console.error("Error creating label:", error);
    res.status(500).json({ error: "Failed to create label" });
  }
};

/**
 * Get project labels
 */
export const getProjectLabels = async (req, res) => {
  try {
    const { projectId } = req.params;

    const labels = await Label.find({ project: projectId });

    res.json({
      success: true,
      message: "Labels fetched successfully",
      data: labels,
    });
  } catch (error) {
    console.error("Error fetching labels:", error);
    res.status(500).json({ error: "Failed to fetch labels" });
  }
};

/**
 * Update label
 */
export const updateLabel = async (req, res) => {
  try {
    const { labelId } = req.params;
    const { name, color, description } = req.body;

    const label = await Label.findById(labelId);
    if (!label) {
      return res.status(404).json({ error: "Label not found" });
    }

    // Update fields
    if (name) label.name = name;
    if (color) label.color = color;
    if (description !== undefined) label.description = description;

    await label.save();

    res.json({
      success: true,
      message: "Label updated successfully",
      data: label,
    });
  } catch (error) {
    console.error("Error updating label:", error);
    res.status(500).json({ error: "Failed to update label" });
  }
};

/**
 * Delete label
 */
export const deleteLabel = async (req, res) => {
  try {
    const { labelId } = req.params;

    const label = await Label.findById(labelId);
    if (!label) {
      return res.status(404).json({ error: "Label not found" });
    }

    // Remove label from all tasks
    await Task.updateMany(
      { labels: labelId },
      { $pull: { labels: labelId } }
    );

    await Label.deleteOne({ _id: labelId });

    res.json({
      success: true,
      message: "Label deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting label:", error);
    res.status(500).json({ error: "Failed to delete label" });
  }
};

/**
 * Create a comment on a task
 */
export async function createTaskComment(req, res) {
  try {
    const { taskId } = req.params;
    const { content } = req.body;
    const userId = req.auth._id;

    if (!content || !content.trim()) {
      return res.status(400).json({ error: "Comment content is required" });
    }

    const task = await Task.findById(taskId).populate("project");
    if (!task) {
      return res.status(404).json({ error: "Task not found" });
    }

    const comment = new Comment({
      content: content.trim(),
      commentOn: {
        model: "Task",
        id: taskId,
      },
      project: task.project._id,
      author: userId,
      authorModel: "User",
      mentions: await notifyComment({ task, project: task.project, content: content.trim(), actorId: userId }),
    });

    await comment.save();
    await comment.populate("author", "name email avatar");

    logTaskActivity({ task, actorId: userId, action: "commented" });
    res.status(201).json({
      success: true,
      message: "Comment created successfully",
      data: comment,
    });
  } catch (error) {
    console.error("Error creating comment:", error);
    res.status(500).json({ error: "Failed to create comment" });
  }
}

/**
 * Get all comments for a task
 */
export async function getTaskComments(req, res) {
  try {
    const { taskId } = req.params;

    const comments = await Comment.find({
      "commentOn.model": "Task",
      "commentOn.id": taskId,
      isDeleted: false,
    })
      .populate("author", "name email avatar")
      .populate("mentions", "name email")
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      message: "Comments fetched successfully",
      data: comments,
    });
  } catch (error) {
    console.error("Error fetching comments:", error);
    res.status(500).json({ error: "Failed to fetch comments" });
  }
}

/**
 * Update a comment
 */
export async function updateTaskComment(req, res) {
  try {
    const { commentId } = req.params;
    const { content } = req.body;
    const userId = req.auth._id;

    const comment = await Comment.findById(commentId);
    if (!comment) {
      return res.status(404).json({ error: "Comment not found" });
    }

    // Check if user is the author
    if (comment.author.toString() !== userId.toString()) {
      return res.status(403).json({ error: "You can only edit your own comments" });
    }

    comment.content = content.trim();
    comment.isEdited = true;
    comment.editedAt = new Date();
    await comment.save();

    await comment.populate("author", "name email avatar");

    res.json({
      success: true,
      message: "Comment updated successfully",
      data: comment,
    });
  } catch (error) {
    console.error("Error updating comment:", error);
    res.status(500).json({ error: "Failed to update comment" });
  }
}

/**
 * Delete a comment
 */
export async function deleteTaskComment(req, res) {
  try {
    const { commentId } = req.params;
    const userId = req.auth._id;

    const comment = await Comment.findById(commentId);
    if (!comment) {
      return res.status(404).json({ error: "Comment not found" });
    }

    // Check if user is the author
    if (comment.author.toString() !== userId.toString()) {
      return res.status(403).json({ error: "You can only delete your own comments" });
    }

    comment.isDeleted = true;
    comment.deletedAt = new Date();
    await comment.save();

    res.json({
      success: true,
      message: "Comment deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting comment:", error);
    res.status(500).json({ error: "Failed to delete comment" });
  }
}

/**
 * Create an attachment for a task
 */
export async function createTaskAttachment(req, res) {
  try {
    const { taskId } = req.params;
    const userId = req.auth._id;
    const fields = await attachmentFields(req.body, (file) => canOpenFile(file, userId));
    if (!fields) return res.status(400).json({ error: "Attach an uploaded file or an https link" });

    const task = await Task.findById(taskId).populate("project");
    if (!task) {
      return res.status(404).json({ error: "Task not found" });
    }

    const attachment = new Attachment({
      ...fields,
      attachedTo: {
        model: "Task",
        id: taskId,
      },
      project: task.project._id,
      workspace: task.project.workspace,
      uploadedBy: userId,
    });

    await attachment.save();
    await attachment.populate("uploadedBy", "name email avatar");

    res.status(201).json({
      success: true,
      message: "Attachment created successfully",
      data: attachment,
    });
  } catch (error) {
    console.error("Error creating attachment:", error);
    res.status(500).json({ error: "Failed to create attachment" });
  }
}

/**
 * Get all attachments for a task
 */
export async function getTaskAttachments(req, res) {
  try {
    const { taskId } = req.params;

    const attachments = await Attachment.find({
      "attachedTo.model": "Task",
      "attachedTo.id": taskId,
      isDeleted: false,
    })
      .populate("uploadedBy", "name email avatar")
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      message: "Attachments fetched successfully",
      data: attachments,
    });
  } catch (error) {
    console.error("Error fetching attachments:", error);
    res.status(500).json({ error: "Failed to fetch attachments" });
  }
}

/**
 * Delete an attachment
 */
export async function deleteTaskAttachment(req, res) {
  try {
    const { attachmentId } = req.params;
    const userId = req.auth._id;

    const attachment = await Attachment.findById(attachmentId);
    if (!attachment) {
      return res.status(404).json({ error: "Attachment not found" });
    }

    // Check if user is the uploader or has permission
    if (attachment.uploadedBy.toString() !== userId.toString() && !isScopeAdmin(req)) {
      return res.status(403).json({ error: "You can only delete your own attachments" });
    }

    attachment.isDeleted = true;
    attachment.deletedAt = new Date();
    await attachment.save();
    await deleteFileIfUnused(attachment.url);

    res.json({
      success: true,
      message: "Attachment deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting attachment:", error);
    res.status(500).json({ error: "Failed to delete attachment" });
  }
}

/**
 * Update task status (for drag-and-drop)
 * PUT /api/tasks/:taskId/status
 */
export const updateTaskStatus = async (req, res) => {
  try {
    const { status, force } = req.body;
    const userId = req.auth._id;
    if (!TASK_STATUSES.includes(status)) {
      return res.status(400).json({ error: `Status must be one of: ${TASK_STATUSES.join(", ")}` });
    }

    const task = await Task.findById(req.params.taskId);
    const previous = task.status;
    const blockers = await applyStatus(task, status, { force });
    if (blockers.length) return res.status(409).json(blockedResponse(blockers));
    await task.save();

    if (previous !== status) {
      await logTaskActivity({
        task,
        actorId: userId,
        action: status === "done" ? "completed" : "moved",
        changes: { status: { from: previous, to: status } },
      });
      notifyStatusChange({ task, status, userId, project: req.project });
      afterTaskChange(task, [{ type: "status_changed", value: status }], userId);
    }
    res.json({ success: true, data: task, message: `Task status updated to ${status}` });
  } catch (error) {
    fail(res, error, "Failed to update task status");
  }
};

export default {
  createTask,
  getProjectTasks,
  getTask,
  updateTask,
  updateTaskStatus,
  updateTaskPosition,
  deleteTask,
  assignTask,
  getTaskAssignments,
  unassignTask,
  createSubtask,
  updateSubtask,
  deleteSubtask,
  createLabel,
  getProjectLabels,
  updateLabel,
  deleteLabel,
  // Comments
  createTaskComment,
  getTaskComments,
  updateTaskComment,
  deleteTaskComment,
  // Attachments
  createTaskAttachment,
  getTaskAttachments,
  deleteTaskAttachment,
};

