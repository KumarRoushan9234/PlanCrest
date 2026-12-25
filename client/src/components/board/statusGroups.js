import { STATUS_META } from "../ui/utils";

const BOARD_STATUSES = ["backlog", "todo", "in_progress", "in_review", "blocked", "done"];

/** One group per board status, in board order, including empty ones. */
export const groupByStatus = (tasks) =>
  BOARD_STATUSES.map((status) => ({ status, label: STATUS_META[status].label, tasks: tasks.filter((t) => t.status === status) }));
