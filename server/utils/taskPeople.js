import Project from "../models/project.js";
import TaskAssignment from "../models/taskAssignment.js";
import User from "../models/user.js";
import Workspace from "../models/workspace.js";
import WorkspaceMember from "../models/workspaceMember.js";
import { sendTaskAssignedEmail } from "./emailTemplates.js";
import { createTaskNotification } from "./notificationHelpers.js";
import { HttpError } from "./workspaceAccess.js";

const isWorkspaceMember = async (workspace, userId) =>
  String(workspace.owner) === String(userId) ||
  Boolean(await WorkspaceMember.exists({ workspace: workspace._id, user: userId, status: "active" }));

/** Assign someone to a task and tell them. Assigning twice is harmless. */
export const assignPerson = async ({ task, assigneeId, actorId, role = "assignee", quiet = false }) => {
  const project = await Project.findById(task.project?._id ?? task.project).select("name key workspace");
  const workspace = await Workspace.findById(project.workspace).select("name owner");
  if (!(await isWorkspaceMember(workspace, assigneeId))) {
    throw new HttpError(400, "Only people in this workspace can be assigned");
  }

  const key = { task: task._id, user: assigneeId, role };
  const alreadyActive = await TaskAssignment.exists({ ...key, status: "active" });
  // Removed assignments are kept, so bring the old one back instead of inserting a duplicate
  const assignment = await TaskAssignment.findOneAndUpdate(
    key,
    { $set: { status: "active", project: project._id, assignedBy: actorId, assignedAt: new Date() } },
    { upsert: true, returnDocument: "after" }
  ).populate("user", "name email avatar");

  if (!quiet && !alreadyActive && String(assigneeId) !== String(actorId)) {
    await notifyAssigned({ task, project, workspace, assigneeId, actorId });
  }
  return assignment;
};

const notifyAssigned = async ({ task, project, workspace, assigneeId, actorId }) => {
  const [assignee, assignedBy] = await Promise.all([
    User.findById(assigneeId).select("name email notificationSettings"),
    User.findById(actorId).select("name"),
  ]);
  if (assignee.notificationSettings?.inApp?.taskAssigned !== false) {
    await createTaskNotification({
      task,
      recipient: assigneeId,
      sender: actorId,
      type: "task_assigned",
      workspace: workspace._id,
      project: project._id,
      title: `${assignedBy.name} assigned you ${task.title}`,
    });
  }
  if (assignee.notificationSettings?.email?.taskAssigned !== false) {
    // Email is slow and may be unconfigured; the request shouldn't wait for it
    sendTaskAssignedEmail({ task, project, workspace, assignedBy, assignee }).catch((error) =>
      console.error("Couldn't send the assignment email:", error.message)
    );
  }
};

/** People whose full name follows an @ in the text. */
export const findMentions = (text, people) => {
  const lower = text.toLowerCase();
  return people.filter((person) => person?.name && lower.includes(`@${person.name.toLowerCase()}`));
};

/** Tell mentioned people, then everyone else assigned, about a new comment. */
export const notifyComment = async ({ task, project, content, actorId }) => {
  const [members, assignments, author] = await Promise.all([
    WorkspaceMember.find({ workspace: project.workspace, status: "active" }).populate("user", "name notificationSettings"),
    TaskAssignment.find({ task: task._id, status: "active" }).populate("user", "name notificationSettings"),
    User.findById(actorId).select("name"),
  ]);
  const mentioned = findMentions(content, members.map((m) => m.user));
  const mentionedIds = new Set(mentioned.map((u) => String(u._id)));
  const assignees = assignments.map((a) => a.user).filter((u) => u && !mentionedIds.has(String(u._id)));

  const notify = (user, type, setting, title) => {
    if (String(user._id) === String(actorId) || user.notificationSettings?.inApp?.[setting] === false) return null;
    return createTaskNotification({
      task,
      recipient: user._id,
      sender: actorId,
      type,
      workspace: project.workspace,
      project: project._id,
      title,
      customMessage: content.slice(0, 200),
    });
  };
  await Promise.all([
    ...mentioned.map((u) => notify(u, "mention", "mentions", `${author.name} mentioned you on ${task.title}`)),
    ...assignees.map((u) => notify(u, "comment_added", "comments", `${author.name} commented on ${task.title}`)),
  ]);
  return mentioned.map((u) => u._id);
};
