import { formatDate } from "../ui/utils";

const DAY = 86400000;
const midnight = (value) => new Date(value).setHours(0, 0, 0, 0);
const isClosed = (task) => task.status === "done" || task.status === "cancelled";

/** Whole days from today to the due date; negative when it has passed. */
export const daysUntil = (date) => Math.round((midnight(date) - midnight(Date.now())) / DAY);

export const dueInfo = (task) => {
  if (!task.dueDate) return null;
  if (isClosed(task)) return { text: formatDate(task.dueDate), tone: "" };
  const days = daysUntil(task.dueDate);
  if (days < 0) return { text: days === -1 ? "Yesterday" : formatDate(task.dueDate), tone: "red" };
  if (days === 0) return { text: "Today", tone: "amber" };
  if (days === 1) return { text: "Tomorrow", tone: "" };
  if (days < 7) return { text: new Date(task.dueDate).toLocaleDateString(undefined, { weekday: "long" }), tone: "" };
  return { text: formatDate(task.dueDate), tone: "" };
};

const BUCKETS = ["Overdue", "Today", "Next 7 days", "Later", "No date", "Done"];

const bucketOf = (task) => {
  if (isClosed(task)) return "Done";
  if (!task.dueDate) return "No date";
  const days = daysUntil(task.dueDate);
  return days < 0 ? "Overdue" : days === 0 ? "Today" : days <= 7 ? "Next 7 days" : "Later";
};

/** [{ label, tasks }] in the order someone would work through them. */
export const groupByDue = (tasks) => {
  const sorted = [...tasks].sort((a, b) => new Date(a.dueDate || 0) - new Date(b.dueDate || 0));
  return BUCKETS.map((label) => ({ label, tasks: sorted.filter((t) => bucketOf(t) === label) })).filter((g) => g.tasks.length);
};
