import Task from "../models/task.js";
import Column from "../models/column.js";

export const TASK_STATUSES = ["backlog", "todo", "in_progress", "in_review", "done", "blocked", "cancelled"];

const COLUMN_TYPE = {
  backlog: "backlog",
  todo: "todo",
  in_progress: "in_progress",
  in_review: "review",
  done: "done",
};

/** Tasks this one is waiting on that are still open. */
export const findOpenBlockers = (task) =>
  task.blockedBy?.length
    ? Task.find({ _id: { $in: task.blockedBy }, status: { $nin: ["done", "cancelled"] } }).select("taskKey title").lean()
    : [];

/**
 * The one place a task changes status, so the completion date, board column and
 * dependency rule stay consistent. Mutates the task without saving it.
 * Returns the open blockers, and changes nothing, when it can't be completed yet.
 */
export const applyStatus = async (task, status, { force = false } = {}) => {
  if (task.status === status) return [];
  if (status === "done" && !force) {
    const blockers = await findOpenBlockers(task);
    if (blockers.length) return blockers;
  }
  task.status = status;
  task.completedAt = status === "done" ? new Date() : null;
  const type = COLUMN_TYPE[status];
  const column = type && (await Column.findOne({ board: task.board, type }).select("_id"));
  if (column) task.column = column._id;
  return [];
};

export const blockedResponse = (blockers) => ({
  error: `Waiting on ${blockers.map((t) => t.taskKey).join(", ")} before this can be completed.`,
  code: "BLOCKED_BY_DEPENDENCY",
  blockedBy: blockers,
});
