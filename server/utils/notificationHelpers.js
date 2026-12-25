import Notification from "../models/notification.js";
import { taskPath } from "./links.js";

/**
 * Create a notification in the database
 */
export const createNotification = async (notificationData) => {
  try {
    const notification = new Notification(notificationData);
    await notification.save();
    
    return notification;
  } catch (error) {
    // 11000: this reminder already went out
    if (error.code !== 11000) console.error("❌ Error creating notification:", error.message);
    throw error;
  }
};

/**
 * Create task-related notification
 */
export const createTaskNotification = async ({
  task,
  recipient,
  sender,
  type,
  workspace,
  project,
  customMessage,
  title,
  externalId,
}) => {
  try {
    const messages = {
      task_assigned: `You have been assigned to task: ${task.title}`,
      task_updated: `Task has been updated: ${task.title}`,
      task_completed: `Task has been completed: ${task.title}`,
      task_due: `Task is due soon: ${task.title}`,
      comment_added: `New comment on task: ${task.title}`,
      mention: `You were mentioned in task: ${task.title}`,
    };
    
    const notificationData = {
      recipient,
      recipientModel: "User",
      sender,
      senderModel: "User",
      type,
      title: title || `Task: ${task.title}`,
      message: customMessage || messages[type] || "Task notification",
      link: taskPath(project, task),
      relatedTo: {
        model: "Task",
        id: task._id,
      },
      workspace,
      project,
      ...(externalId && { externalId }),
    };
    
    const notification = await createNotification(notificationData);
    return notification;
  } catch (error) {
    // 11000: this reminder already went out
    if (error.code !== 11000) console.error("❌ Error creating task notification:", error.message);
    throw error;
  }
};

/**
 * Create calendar-related notification
 */
export const createCalendarNotification = async ({
  event,
  recipient,
  sender,
  type,
  workspace,
  customMessage,
  externalId,
}) => {
  try {
    const messages = {
      event_created: `New event: ${event.title}`,
      event_updated: `Event updated: ${event.title}`,
      event_reminder: `Event reminder: ${event.title} starts soon`,
      event_cancelled: `Event cancelled: ${event.title}`,
    };
    
    // Map calendar event types to notification types
    const notificationTypeMap = {
      event_created: "event_invitation",
      event_invitation: "event_invitation",
      event_updated: "event_invitation",
      event_reminder: "event_reminder",
      event_cancelled: "event_invitation",
      event_response: "event_response",
    };

    const notificationData = {
      recipient,
      recipientModel: "User",
      sender,
      senderModel: "User",
      type: notificationTypeMap[type] || "event_invitation",
      title: `Event: ${event.title}`,
      message: customMessage || messages[type] || "Calendar notification",
      link: "/calendar",
      relatedTo: {
        model: "CalendarEvent",
        id: event._id,
      },
      workspace,
      ...(externalId ? { externalId } : {}),
    };
    
    const notification = await createNotification(notificationData);
    return notification;
  } catch (error) {
    // 11000: this reminder already went out
    if (error.code !== 11000) console.error("❌ Error creating calendar notification:", error.message);
    throw error;
  }
};

/**
 * Mark notification as read
 */
export const markNotificationAsRead = async (notificationId) => {
  try {
    const notification = await Notification.findByIdAndUpdate(
      notificationId,
      {
        isRead: true,
        readAt: new Date(),
      },
      { returnDocument: "after" }
    );
    
    if (!notification) {
      throw new Error("Notification not found");
    }
    
    return notification;
  } catch (error) {
    console.error("❌ Error marking notification as read:", error.message);
    throw error;
  }
};

/**
 * Mark all notifications as read for a user
 */
export const markAllNotificationsAsRead = async (userId) => {
  try {
    const result = await Notification.updateMany(
      {
        recipient: userId,
        isRead: false,
      },
      {
        isRead: true,
        readAt: new Date(),
      }
    );
    
    return result.modifiedCount;
  } catch (error) {
    console.error("❌ Error marking all notifications as read:", error.message);
    throw error;
  }
};

/**
 * Get unread notification count for a user
 */
export const getUnreadNotificationCount = async (userId) => {
  try {
    const count = await Notification.countDocuments({
      recipient: userId,
      isRead: false,
    });
    
    return count;
  } catch (error) {
    throw error;
  }
};
