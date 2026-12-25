import Notification from "../models/notification.js";
import CalendarEvent from "../models/calendarEvent.js";
import Task from "../models/task.js";
import TaskAssignment from "../models/taskAssignment.js";
import Workspace from "../models/workspace.js";
import { sendTaskDeadlineReminder } from "./emailTemplates.js";
import { generateRecurringEvents } from "./calendarHelpers.js";
import { getInstance, isFeatureOn } from "./instance.js";
import { absoluteUrl } from "./links.js";
import { messageEmail, sendSimpleEmail } from "./mailService.js";
import { createCalendarNotification, createTaskNotification } from "./notificationHelpers.js";

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const REMIND_BEFORE_MS = 24 * HOUR_MS;
const DUPLICATE_KEY = 11000;

const remind = async (task, assignee, workspace) => {
  // The unique (externalId, recipient) index makes this safe to repeat, and to
  // run on several servers at once: only the first insert succeeds.
  try {
    await createTaskNotification({
      task,
      recipient: assignee._id,
      type: "task_due",
      workspace: workspace._id,
      project: task.project._id,
      title: `${task.title} is due soon`,
      externalId: `task_due:${task._id}:${task.dueDate.toISOString()}`,
    });
  } catch (error) {
    if (error.code === DUPLICATE_KEY) return;
    throw error;
  }
  if (assignee.notificationSettings?.email?.deadlineReminder !== false) {
    await sendTaskDeadlineReminder({ task, project: task.project, workspace, assignee });
  }
};

const remindEvent = async (event, start, user, externalId) => {
  if (user.notificationSettings?.inApp?.eventReminder === false) return;
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: event.timezone || "UTC", timeZoneName: "short" }).format(start);
  try {
    await createCalendarNotification({ event, recipient: user._id, type: "event_reminder", workspace: event.workspace, customMessage: `${event.title} starts at ${time}`, externalId });
  } catch (error) {
    if (error.code === DUPLICATE_KEY) return;
    throw error;
  }
  if (user.notificationSettings?.email?.eventReminder !== false) {
    const lines = [`Starts at ${time}`, event.location].filter(Boolean);
    await sendSimpleEmail({
      to: user.email,
      subject: `${event.title} starts soon`,
      html: messageEmail({ heading: event.title, lines, button: { label: "Open calendar", url: event.meetingLink || absoluteUrl("/calendar") } }),
      text: `${event.title}\n${lines.join("\n")}\n${event.meetingLink || absoluteUrl("/calendar")}`,
    });
  }
};

/** Remind assignees about open tasks due in the next day. */
export const sendDueReminders = async (now = new Date()) => {
  const tasks = await Task.find({
    dueDate: { $gte: now, $lte: new Date(now.getTime() + REMIND_BEFORE_MS) },
    status: { $nin: ["done", "cancelled"] },
    isArchived: false,
  }).populate("project", "name key workspace");

  for (const task of tasks) {
    if (!task.project) continue;
    const [workspace, assignments] = await Promise.all([
      Workspace.findById(task.project.workspace).select("name"),
      TaskAssignment.find({ task: task._id, status: "active", role: "assignee" }).populate("user", "name email notificationSettings"),
    ]);
    for (const { user } of assignments) {
      if (!user || user.notificationSettings?.inApp?.deadlineReminder === false) continue;
      await remind(task, user, workspace).catch((error) => console.error("Reminder failed:", error.message));
    }
  }
};

/** Tell people an event is about to start. Runs every minute; the externalId makes each reminder go out once. */
export const sendEventReminders = async (now = new Date()) => {
  const horizon = new Date(now.getTime() + 24 * HOUR_MS);
  const events = await CalendarEvent.find({
    "reminders.0": { $exists: true },
    status: { $ne: "cancelled" },
    $or: [{ startDate: { $gt: now, $lte: horizon } }, { "recurring.enabled": true, startDate: { $lte: horizon } }],
  }).populate("attendees.user createdBy", "name email notificationSettings");

  for (const event of events) {
    const starts = generateRecurringEvents(event, now, horizon).map((e) => new Date(e.startDate)).filter((start) => start > now && start <= horizon);
    const declined = new Set(event.attendees.filter((a) => a.response === "declined").map((a) => String(a.user?._id)));
    const people = new Map([event.createdBy, ...event.attendees.map((a) => a.user)].filter((u) => u && !declined.has(String(u._id))).map((u) => [String(u._id), u]));
    for (const start of starts) {
      for (const { minutesBefore } of event.reminders) {
        if (start.getTime() - minutesBefore * MINUTE_MS > now.getTime()) continue;
        const externalId = `event_reminder:${event._id}:${start.toISOString()}:${minutesBefore}`;
        const told = new Set((await Notification.find({ externalId }).distinct("recipient")).map(String));
        for (const user of people.values()) {
          if (told.has(String(user._id))) continue;
          await remindEvent(event, start, user, externalId).catch((error) => console.error("Reminder failed:", error.message));
        }
      }
    }
  }
};

const every = (ms, name, job) => {
  let busy = false;
  const run = async () => {
    if (busy) return;
    busy = true;
    try {
      await job();
    } catch (error) {
      console.error(`${name} failed:`, error.message);
    } finally {
      busy = false;
    }
  };
  run();
  const timer = setInterval(run, ms);
  timer.unref();
  return timer;
};

/** Start the background reminders. Returns a function that stops them. */
export const startReminders = () => {
  const whenOn = (feature, job) => async () => {
    await getInstance();
    if (isFeatureOn(feature)) await job();
  };
  const timers = [every(HOUR_MS, "Due-date reminders", whenOn("projects", sendDueReminders)), every(MINUTE_MS, "Event reminders", whenOn("calendar", sendEventReminders))];
  return () => timers.forEach(clearInterval);
};
