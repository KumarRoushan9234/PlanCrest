import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { absoluteUrl, projectPath, taskPath } from "./links.js";
import { escapeHtml, sendSimpleEmail } from "./mailService.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Brand name constant
const BRAND_NAME = "PlanCrest";

/**
 * Read HTML template file
 */
const readTemplate = (templateName) => {
  try {
    const templatePath = path.join(__dirname, "../templates/emails", `${templateName}.html`);
    return fs.readFileSync(templatePath, "utf8");
  } catch (error) {
    console.error(`❌ Error reading template ${templateName}:`, error.message);
    throw new Error(`Template ${templateName} not found`);
  }
};

/**
 * Replace placeholders in template with actual values
 */
const replacePlaceholders = (template, data) => {
  let result = template;
  
  Object.keys(data).forEach((key) => {
    // Names and titles come from people, so they go in as text, never as markup
    const value = escapeHtml(data[key] || "");
    result = result.replaceAll(`{{${key}}}`, () => value);
  });
  
  // Handle conditional sections
  result = result.replace(/{{#if\s+(\w+)}}([\s\S]*?){{\/if}}/g, (match, key, content) => {
    return data[key] ? content : "";
  });
  
  return result;
};

/**
 * Get priority color based on priority level
 */
const getPriorityColor = (priority) => {
  const colors = {
    high: "#dc3545",
    medium: "#ffc107",
    low: "#28a745",
  };
  return colors[priority] || "#6c757d";
};

/**
 * Format date for email display
 */
const formatDate = (date) => {
  if (!date) return "";
  const d = new Date(date);
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};

/**
 * Format time for email display
 */
const formatTime = (date) => {
  if (!date) return "";
  const d = new Date(date);
  return d.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });
};

/**
 * Calculate time remaining until deadline
 */
const getTimeRemaining = (dueDate) => {
  const now = new Date();
  const due = new Date(dueDate);
  const diff = due - now;
  
  if (diff < 0) return "Overdue";
  
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const days = Math.floor(hours / 24);
  
  if (days > 0) return `${days} day${days > 1 ? "s" : ""}`;
  if (hours > 0) return `${hours} hour${hours > 1 ? "s" : ""}`;
  return "Less than an hour";
};

/**
 * Send project created email to workspace members
 */
export const sendProjectCreatedEmail = async ({ project, workspace, creator, members }) => {
  try {
    const template = readTemplate("project-created");
    
    const emailPromises = members.map(async (member) => {
      const emailData = {
        memberName: member.user?.name || member.name || "Team Member",
        projectName: project.name,
        projectKey: project.key,
        projectDescription: project.description || "No description provided",
        createdBy: creator.name,
        workspaceName: workspace.name,
        projectUrl: absoluteUrl(projectPath(project)),
        year: new Date().getFullYear(),
      };
      
      const html = replacePlaceholders(template, emailData);

      return sendSimpleEmail({
        to: member.user?.email || member.email,
        subject: `🎉 New Project Created: ${project.name}`,
        html,
      });
    });
    
    await Promise.all(emailPromises);
  } catch (error) {
    console.error("❌ Error sending project created emails:", error.message);
    throw error;
  }
};

/**
 * Send task assigned email to assigned users
 */
export const sendTaskAssignedEmail = async ({ task, project, workspace, assignedBy, assignee }) => {
  try {
    const template = readTemplate("task-assigned");
    
    const emailData = {
      assigneeName: assignee.name,
      assignedBy: assignedBy.name,
      projectName: project.name,
      taskTitle: task.title,
      taskDescription: task.description || "No description provided",
      taskKey: task.taskKey,
      priority: task.priority || "medium",
      priorityColor: getPriorityColor(task.priority),
      dueDate: task.dueDate ? formatDate(task.dueDate) : null,
      status: task.status,
      workspaceName: workspace.name,
      taskUrl: absoluteUrl(taskPath(project, task)),
      year: new Date().getFullYear(),
    };
    
    const html = replacePlaceholders(template, emailData);
    
    await sendSimpleEmail({
      to: assignee.email,
      subject: `✅ New Task Assigned: ${task.title}`,
      html,
    });
    
  } catch (error) {
    console.error("❌ Error sending task assigned email:", error.message);
    throw error;
  }
};

/**
 * Send workspace invitation email
 */
export const sendWorkspaceInvitationEmail = async ({ workspace, invitedBy, inviteeEmail, role, token, expiresIn }) => {
  try {
    const template = readTemplate("workspace-invitation");
    
    const emailData = {
      workspaceName: workspace.name,
      workspaceDescription: workspace.description || "",
      invitedBy: invitedBy.name,
      role: role.charAt(0).toUpperCase() + role.slice(1),
      inviteeEmail,
      acceptUrl: absoluteUrl(`/invite/${token}`),
      declineUrl: absoluteUrl(`/invite/${token}`),
      expiresIn: expiresIn || 7,
      year: new Date().getFullYear(),
    };
    
    const html = replacePlaceholders(template, emailData);
    
    await sendSimpleEmail({
      to: inviteeEmail,
      subject: `🎊 You're Invited to Join ${workspace.name} on PlanCrest`,
      html,
    });
    
  } catch (error) {
    console.error("❌ Error sending workspace invitation email:", error.message);
    throw error;
  }
};

/**
 * Send invitation accepted email to workspace owner
 */
export const sendInvitationAcceptedEmail = async ({ workspace, owner, newMember, role }) => {
  try {
    const template = readTemplate("invitation-accepted");
    
    const emailData = {
      ownerName: owner.name,
      memberName: newMember.name,
      memberEmail: newMember.email,
      workspaceName: workspace.name,
      role: role.charAt(0).toUpperCase() + role.slice(1),
      joinedDate: formatDate(new Date()),
      workspaceUrl: absoluteUrl("/dashboard"),
      year: new Date().getFullYear(),
    };
    
    const html = replacePlaceholders(template, emailData);
    
    await sendSimpleEmail({
      to: owner.email,
      subject: `🎉 ${newMember.name} Accepted Your Invitation to ${workspace.name}`,
      html,
    });
    
  } catch (error) {
    console.error("❌ Error sending invitation accepted email:", error.message);
    throw error;
  }
};

/**
 * Send task deadline reminder email
 */
export const sendTaskDeadlineReminder = async ({ task, project, workspace, assignee }) => {
  try {
    const template = readTemplate("task-deadline-reminder");
    
    const emailData = {
      assigneeName: assignee.name,
      taskTitle: task.title,
      taskDescription: task.description || "No description provided",
      taskKey: task.taskKey,
      projectName: project.name,
      dueDate: formatDate(task.dueDate),
      dueDateFormatted: formatDate(task.dueDate),
      timeRemaining: getTimeRemaining(task.dueDate),
      status: task.status,
      workspaceName: workspace.name,
      taskUrl: absoluteUrl(taskPath(project, task)),
      notificationSettingsUrl: absoluteUrl("/profile-settings"),
      year: new Date().getFullYear(),
    };
    
    const html = replacePlaceholders(template, emailData);
    
    await sendSimpleEmail({
      to: assignee.email,
      subject: `⏰ Task Deadline Reminder: ${task.title}`,
      html,
    });
    
  } catch (error) {
    console.error("❌ Error sending task deadline reminder:", error.message);
    throw error;
  }
};

/**
 * Send task completed email
 */
export const sendTaskCompletedEmail = async ({ task, project, workspace, completedBy, recipient }) => {
  try {
    const template = readTemplate("task-completed");
    
    const emailData = {
      recipientName: recipient.name,
      completedBy: completedBy.name,
      taskTitle: task.title,
      taskKey: task.taskKey,
      projectName: project.name,
      completedDate: formatDate(task.completedAt || new Date()),
      workspaceName: workspace.name,
      taskUrl: absoluteUrl(taskPath(project, task)),
      year: new Date().getFullYear(),
    };
    
    const html = replacePlaceholders(template, emailData);
    
    await sendSimpleEmail({
      to: recipient.email,
      subject: `✅ Task Completed: ${task.title}`,
      html,
    });
    
  } catch (error) {
    console.error("❌ Error sending task completed email:", error.message);
    throw error;
  }
};

/**
 * Send calendar event email
 */
export const sendCalendarEventEmail = async ({ event, workspace, attendee, creator }) => {
  try {
    const template = readTemplate("calendar-event-created");
    
    const attendeesList = event.attendees
      ?.map((a) => a.user?.name || a.name)
      .join(", ");
    
    const emailData = {
      attendeeName: attendee.name,
      eventTitle: event.title,
      eventDescription: event.description || "",
      createdBy: creator.name,
      startDate: formatDate(event.startDate),
      startTime: formatTime(event.startDate),
      endTime: formatTime(event.endDate),
      timezone: event.timezone || "UTC",
      location: event.location || null,
      meetingLink: event.meetingLink || null,
      attendees: attendeesList,
      recurring: event.recurring?.enabled,
      recurringPattern: event.recurring?.frequency || "",
      eventUrl: absoluteUrl("/calendar"),
      calendarUrl: absoluteUrl("/calendar"),
      notificationSettingsUrl: absoluteUrl("/profile-settings"),
      year: new Date().getFullYear(),
    };
    
    const html = replacePlaceholders(template, emailData);
    
    await sendSimpleEmail({
      to: attendee.email,
      subject: `📅 New Event: ${event.title}`,
      html,
    });
    
  } catch (error) {
    console.error("❌ Error sending calendar event email:", error.message);
    throw error;
  }
};

/**
 * Send event reminder email
 */
export const sendEventReminderEmail = async ({ event, workspace, attendee }) => {
  try {
    // Use the same template as calendar-event-created for reminders
    const template = readTemplate("calendar-event-created");
    
    const emailData = {
      attendeeName: attendee.name,
      eventTitle: event.title,
      eventDescription: event.description || "",
      createdBy: "Event Reminder",
      startDate: formatDate(event.startDate),
      startTime: formatTime(event.startDate),
      endTime: formatTime(event.endDate),
      timezone: event.timezone || "UTC",
      location: event.location || null,
      meetingLink: event.meetingLink || null,
      eventUrl: absoluteUrl("/calendar"),
      calendarUrl: absoluteUrl("/calendar"),
      notificationSettingsUrl: absoluteUrl("/profile-settings"),
      year: new Date().getFullYear(),
    };
    
    const html = replacePlaceholders(template, emailData);
    
    await sendSimpleEmail({
      to: attendee.email,
      subject: `⏰ Reminder: ${event.title} - Starting Soon`,
      html,
    });
    
  } catch (error) {
    console.error("❌ Error sending event reminder:", error.message);
    throw error;
  }
};

/**
 * Send activity notification email
 */
export const sendActivityNotification = async ({ activity, user, workspace }) => {
  try {
    // For now, use a simple text email for activity notifications
    // Can create a dedicated template later
    const activityUrl = absoluteUrl("/dashboard/activity");
    
    const html = `
      <div style="font-family: Arial, sans-serif;">
        <h2>New Activity in ${workspace.name}</h2>
        <p>Hi ${user.name},</p>
        <p>A new activity was recorded:</p>
        <div style="background-color: #f8f9fa; padding: 15px; border-radius: 5px;">
          <p><strong>Action:</strong> ${activity.action}</p>
          <p><strong>Type:</strong> ${activity.targetType}</p>
          <p><strong>By:</strong> ${activity.actor?.name || "System"}</p>
        </div>
        <p><a href="${activityUrl}">View Activity Log</a></p>
      </div>
    `;
    
    await sendSimpleEmail({
      to: user.email,
      subject: `📊 New Activity in ${workspace.name}`,
      html,
    });
    
  } catch (error) {
    console.error("❌ Error sending activity notification:", error.message);
    throw error;
  }
};

export default {
  sendProjectCreatedEmail,
  sendTaskAssignedEmail,
  sendWorkspaceInvitationEmail,
  sendInvitationAcceptedEmail,
  sendTaskDeadlineReminder,
  sendTaskCompletedEmail,
  sendCalendarEventEmail,
  sendEventReminderEmail,
  sendActivityNotification,
};

