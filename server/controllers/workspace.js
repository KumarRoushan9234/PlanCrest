import Workspace from "../models/workspace.js";
import { getAccessibleProjects } from "../utils/projectAccess.js";
import { withTaskExtras } from "../utils/taskQueries.js";
import WorkspaceMember from "../models/workspaceMember.js";
import User from "../models/user.js";
import Project from "../models/project.js";
import Task from "../models/task.js";
import ActivityLog from "../models/activityLog.js";
import ProjectMember from "../models/projectMember.js";
import TaskAssignment from "../models/taskAssignment.js";
import { leaveChannels } from "../utils/channelHelpers.js";
import { disconnect } from "../utils/live.js";
import { cleanFeatureKeys } from "../utils/features.js";
import { createWorkspaceFor } from "../utils/workspaceFactory.js";
import { MEMBER_ROLES, joinWorkspace } from "./invitations.js";
import { updateLastSelectedWorkspace, getLastSelectedItems } from "../utils/lastSelected.js";

/**
 * Create a new workspace
 */
export const createWorkspace = async (req, res) => {
  try {
    const { description, companyInfo } = req.body;
    const name = String(req.body.name || "").trim().slice(0, 100);
    const userId = req.auth._id;

    // Validation
    if (!name) {
      return res.status(400).json({ error: "Workspace name is required" });
    }

    const workspace = await createWorkspaceFor(userId, { name, description, companyInfo });

    res.status(201).json({
      success: true,
      message: "Workspace created successfully",
      data: workspace,
    });
  } catch (error) {
    console.error("Error creating workspace:", error);
    res.status(500).json({ error: "Failed to create workspace" });
  }
};

/**
 * Get all workspaces for current user
 */
export const getUserWorkspaces = async (req, res) => {
  try {
    const userId = req.auth._id;

    // Get workspaces where user is owner
    const ownedWorkspaces = await Workspace.find({
      owner: userId,
      status: "active",
    }).select("name slug description logo createdAt settings.disabledFeatures");

    // Get workspaces where user is a member
    const memberships = await WorkspaceMember.find({
      user: userId,
      status: "active",
    }).populate("workspace", "name slug description logo createdAt status settings.disabledFeatures");

    const memberWorkspaces = memberships
      // Owners have a membership record too, but are already listed above
      .filter(m => m.workspace?.status === "active" && m.role !== "owner" && !ownedWorkspaces.some(w => w._id.equals(m.workspace._id)))
      .map(m => ({
        ...m.workspace.toObject(),
        role: m.role,
      }));

    // Combine and deduplicate
    const allWorkspaces = [
      ...ownedWorkspaces.map(w => ({ ...w.toObject(), role: "owner" })),
      ...memberWorkspaces,
    ];

    res.json({
      success: true,
      message: "Workspaces fetched successfully",
      data: allWorkspaces,
    });
  } catch (error) {
    console.error("Error fetching workspaces:", error);
    res.status(500).json({ error: "Failed to fetch workspaces" });
  }
};

/**
 * Get workspace details
 */
export const getWorkspace = async (req, res) => {
  try {
    // Workspace already attached by middleware - reuse it
    const workspace = req.workspace;
    const member = req.workspaceMember;
    const isOwner = req.isWorkspaceOwner;

    // Update user's last selected workspace
    await updateLastSelectedWorkspace(req.auth._id, {
      id: workspace._id,
      name: workspace.name,
    });

    // Add user's role to response
    const workspaceData = {
      ...workspace.toObject(),
      userRole: isOwner ? "owner" : member?.role,
    };

    res.json({
      success: true,
      message: "Workspace fetched successfully",
      data: workspaceData,
    });
  } catch (error) {
    console.error("Error fetching workspace:", error);
    res.status(500).json({ error: "Failed to fetch workspace" });
  }
};

/**
 * Update workspace
 */
export const updateWorkspace = async (req, res) => {
  try {
    const { name, description, companyInfo, logo, disabledFeatures } = req.body;
    // Workspace already attached by middleware
    const workspace = req.workspace;

    // Update fields
    if (name) workspace.name = name;
    if (description !== undefined) workspace.description = description;
    if (companyInfo) workspace.companyInfo = { ...workspace.companyInfo, ...companyInfo };
    if (logo !== undefined) workspace.logo = logo;
    if (disabledFeatures) workspace.settings.disabledFeatures = cleanFeatureKeys(disabledFeatures);

    await workspace.save();

    res.json({
      success: true,
      message: "Workspace updated successfully",
      data: workspace,
    });
  } catch (error) {
    console.error("Error updating workspace:", error);
    res.status(500).json({ error: "Failed to update workspace" });
  }
};

/**
 * Delete workspace (archive)
 */
export const deleteWorkspace = async (req, res) => {
  try {
    // Workspace already attached by middleware
    const workspace = req.workspace;

    // Archive instead of delete
    workspace.status = "archived";
    await workspace.save();

    res.json({
      success: true,
      message: "Workspace archived successfully",
    });
  } catch (error) {
    console.error("Error deleting workspace:", error);
    res.status(500).json({ error: "Failed to delete workspace" });
  }
};

/**
 * Get workspace members
 */
export const getWorkspaceMembers = async (req, res) => {
  try {
    const workspaceId = req.params.workspaceId;
    const workspace = req.workspace; // Already fetched

    // Get all members with user details
    const members = await WorkspaceMember.find({
      workspace: workspaceId,
      status: "active",
    }).populate("user", "name email avatar title department");

    // Build project membership map for members in this workspace
    const projectsInWorkspace = await (await import("../models/project.js")).default
      .find({ workspace: workspaceId })
      .select("_id name");

    const ProjectMember = (await import("../models/projectMember.js")).default;

    // Helper to load a user's projects within this workspace
    const loadUserProjects = async (userId) => {
      const memberships = await ProjectMember.find({ user: userId, status: "active" })
        .select("project role")
        .populate({ path: "project", select: "_id name workspace" });
      return memberships
        .filter((m) => m.project && m.project.workspace?.toString() === workspaceId.toString())
        .map((m) => ({ _id: m.project._id, name: m.project.name, role: m.role }));
    };

    // Add owner to the list
    const owner = await User.findById(workspace.owner).select("name email avatar title department");
    
    const ownerProjects = owner ? await loadUserProjects(owner._id) : [];

    const allMembers = [
      owner && {
        user: owner,
        role: "owner",
        joinedAt: workspace.createdAt,
        status: "active",
        projects: ownerProjects,
      },
      ...(
        await Promise.all(
          // the owner is listed once, above, even though they also have a membership record
          members.filter((m) => String(m.user?._id) !== String(workspace.owner)).map(async (m) => ({
            _id: m._id,
            user: m.user,
            role: m.role,
            joinedAt: m.joinedAt,
            status: m.status,
            customPermissions: m.customPermissions,
            projects: await loadUserProjects(m.user?._id),
          }))
        )
      ),
    ].filter(Boolean);

    res.json({
      success: true,
      message: "Workspace members fetched successfully",
      data: allMembers,
    });
  } catch (error) {
    console.error("Error fetching workspace members:", error);
    res.status(500).json({ error: "Failed to fetch workspace members" });
  }
};

/**
 * Add member to workspace
 */
export const addWorkspaceMember = async (req, res) => {
  try {
    const { userId, role, customPermissions } = req.body;
    const workspaceId = req.params.workspaceId;
    const addedBy = req.auth._id;

    // Validation
    if (!userId || !role) {
      return res.status(400).json({ error: "User ID and role are required" });
    }

    if (!MEMBER_ROLES.includes(role)) return res.status(400).json({ error: "Role must be admin, employee or client" });
    if (role === "admin" && !req.isWorkspaceOwner) return res.status(403).json({ error: "Only the workspace owner can add admins" });
    if (!(await User.exists({ _id: userId }))) return res.status(404).json({ error: "User not found" });
    if (await WorkspaceMember.exists({ workspace: workspaceId, user: userId, status: "active" })) {
      return res.status(400).json({ error: "User is already a workspace member" });
    }

    const member = await joinWorkspace({ workspaceId, userId, role, invitedBy: addedBy });
    if (customPermissions) {
      member.customPermissions = customPermissions;
      await member.save();
    }
    await member.populate("user", "name email avatar");

    res.status(201).json({
      success: true,
      message: "Member added successfully",
      data: member,
    });
  } catch (error) {
    console.error("Error adding workspace member:", error);
    res.status(500).json({ error: "Failed to add workspace member" });
  }
};

/**
 * Update member role and permissions
 */
export const updateWorkspaceMember = async (req, res) => {
  try {
    const { userId } = req.params;
    const { role, customPermissions } = req.body;
    const workspaceId = req.params.workspaceId;

    // Find member
    const member = await WorkspaceMember.findOne({
      workspace: workspaceId,
      user: userId,
      status: "active",
    });

    if (!member) {
      return res.status(404).json({ error: "Member not found" });
    }

    // Role changes can never create or remove an owner, and admins are managed by the owner
    if (role && !["admin", "employee", "client"].includes(role)) {
      return res.status(400).json({ error: "Role must be admin, employee or client" });
    }
    if (String(userId) === String(req.workspace.owner)) {
      return res.status(403).json({ error: "The workspace owner's role can't be changed" });
    }
    if (!req.isWorkspaceOwner && (role === "admin" || member.role === "admin")) {
      return res.status(403).json({ error: "Only the workspace owner can manage admins" });
    }

    // Update fields
    if (role) member.role = role;
    if (customPermissions) member.customPermissions = { ...member.customPermissions, ...customPermissions };

    await member.save();

    res.json({
      success: true,
      message: "Member updated successfully",
      data: member,
    });
  } catch (error) {
    console.error("Error updating workspace member:", error);
    res.status(500).json({ error: "Failed to update workspace member" });
  }
};

/**
 * Remove member from workspace
 */
export const removeWorkspaceMember = async (req, res) => {
  try {
    const { userId } = req.params;
    const workspaceId = req.params.workspaceId;

    const member = await WorkspaceMember.findOne({
      workspace: workspaceId,
      user: userId,
    });

    if (!member) {
      return res.status(404).json({ error: "Member not found" });
    }
    if (String(userId) === String(req.workspace.owner)) {
      return res.status(403).json({ error: "The workspace owner can't be removed" });
    }
    if (!req.isWorkspaceOwner && member.role === "admin") {
      return res.status(403).json({ error: "Only the workspace owner can remove an admin" });
    }

    // Mark as removed instead of deleting
    member.status = "removed";
    member.assignedProjects = [];
    await member.save();
    // Out of its channels and projects too, and out of any tab they have open
    await Promise.all([
      leaveChannels({ workspace: workspaceId }, userId),
      ProjectMember.updateMany({ user: userId, project: { $in: await Project.find({ workspace: workspaceId }).distinct("_id") } }, { status: "removed" }),
    ]);
    disconnect(userId, workspaceId);

    res.json({
      success: true,
      message: "Member removed successfully",
    });
  } catch (error) {
    console.error("Error removing workspace member:", error);
    res.status(500).json({ error: "Failed to remove workspace member" });
  }
};

/**
 * Get user's last selected items
 */
export const getLastSelected = async (req, res) => {
  try {
    const userId = req.auth._id;
    const lastSelected = await getLastSelectedItems(userId);

    res.json({
      success: true,
      message: "Last selected items fetched successfully",
      data: lastSelected,
    });
  } catch (error) {
    console.error("Error fetching last selected items:", error);
    res.status(500).json({ error: "Failed to fetch last selected items" });
  }
};

/**
 * Get all tasks across all projects in a workspace
 */
export const getWorkspaceTasks = async (req, res) => {
  try {
    const userId = req.auth._id;

    // Only projects this user can open (requireWorkspaceMember attached the scope)
    const projects = await getAccessibleProjects(
      {
        workspace: req.workspace,
        workspaceMember: req.workspaceMember,
        isWorkspaceOwner: req.isWorkspaceOwner,
        userId,
      },
      "_id"
    );

    const query = {
      project: { $in: projects.map((p) => p._id) },
      isArchived: false,
    };
    if (req.query.assignedToMe === "true") {
      query._id = {
        $in: await TaskAssignment.find({ user: userId, status: "active" }).distinct("task"),
      };
    }

    const tasks = await Task.find(query)
      .populate("project", "name key color")
      .populate("createdBy", "name email")
      .populate("column", "name color")
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: await withTaskExtras(tasks),
    });
  } catch (error) {
    console.error("Error fetching workspace tasks:", error);
    res.status(500).json({ error: "Failed to fetch workspace tasks" });
  }
};

/**
 * Get comprehensive workspace activity feed
 * GET /api/workspaces/:workspaceId/activity
 */
export const getWorkspaceActivity = async (req, res) => {
  try {
    const { limit = 30, before, type, userId: actorId, projectId } = req.query;
    const pageSize = Math.min(Math.max(parseInt(limit, 10) || 30, 1), 100);

    const projects = await getAccessibleProjects(
      {
        workspace: req.workspace,
        workspaceMember: req.workspaceMember,
        isWorkspaceOwner: req.isWorkspaceOwner,
        userId: req.auth._id,
      },
      "_id"
    );
    const allowed = projects.map((p) => String(p._id));
    if (projectId && !allowed.includes(String(projectId))) {
      return res.status(403).json({ error: "Access denied" });
    }
    const scope = projectId ? [projectId] : allowed;

    const query = {
      workspace: req.workspace._id,
      $or: [{ project: { $in: scope } }, ...(projectId ? [] : [{ project: { $exists: false } }, { project: null }])],
    };
    if (type) query.targetType = type;
    if (actorId) query.actor = actorId;
    if (before) query.createdAt = { $lt: new Date(before) };

    const logs = await ActivityLog.find(query)
      .sort({ createdAt: -1 })
      .limit(pageSize + 1)
      .populate("actor", "name email avatar")
      .populate("project", "name key color")
      .lean();

    const hasMore = logs.length > pageSize;
    const data = logs.slice(0, pageSize);

    res.json({
      success: true,
      data,
      nextCursor: hasMore ? data[data.length - 1].createdAt : null,
    });
  } catch (error) {
    console.error("Error fetching workspace activity:", error);
    res.status(500).json({ error: "Failed to fetch workspace activity" });
  }
};

/**
 * Get user overview data for workspace
 * GET /api/workspaces/:workspaceId/overview
 */
export const getWorkspaceOverview = async (req, res) => {
  try {
    const { workspaceId } = req.params;
    const userId = req.auth._id;

    // Get workspace first
    const workspace = await Workspace.findById(workspaceId);
    if (!workspace) {
      return res.status(404).json({ error: "Workspace not found" });
    }

    // Check if user is owner or member
    const isOwner = workspace.owner.toString() === userId.toString();
    const member = await WorkspaceMember.findOne({
      workspace: workspaceId,
      user: userId,
      status: "active",
    });

    if (!isOwner && !member) {
      return res.status(403).json({ error: "Access denied" });
    }

    const overview = {
      tasks: {
        assigned: [],
        overdue: [],
        dueSoon: [],
        completed: []
      },
      notifications: {
        unread: [],
        read: []
      },
      activities: [],
      stats: {
        totalTasks: 0,
        completedTasks: 0,
        overdueTasks: 0,
        unreadNotifications: 0,
        recentActivities: 0
      }
    };

    // 1. Get user's assigned tasks
    try {
      const Task = (await import('../models/task.js')).default;
      const TaskAssignment = (await import('../models/taskAssignment.js')).default;
      
      // Get task assignments for user
      const assignments = await TaskAssignment.find({ 
        user: userId,
        role: 'assignee'
      }).populate('task');

      const taskIds = assignments.map(a => a.task._id);
      
      if (taskIds.length > 0) {
        const tasks = await Task.find({ 
          _id: { $in: taskIds },
          workspace: workspaceId
        })
          .populate('project', 'name key')
          .populate('createdBy', 'name email avatar')
          .sort({ createdAt: -1 });

        // Categorize tasks
        const now = new Date();
        const twoDaysFromNow = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);

        tasks.forEach(task => {
          if (task.status === 'completed' || task.status === 'done') {
            overview.tasks.completed.push(task);
          } else {
            overview.tasks.assigned.push(task);
            
            // Check if overdue
            if (task.dueDate && new Date(task.dueDate) < now) {
              overview.tasks.overdue.push(task);
            }
            // Check if due soon (within 2 days)
            else if (task.dueDate && new Date(task.dueDate) <= twoDaysFromNow) {
              overview.tasks.dueSoon.push(task);
            }
          }
        });

        overview.stats.totalTasks = tasks.length;
        overview.stats.completedTasks = overview.tasks.completed.length;
        overview.stats.overdueTasks = overview.tasks.overdue.length;
      }
    } catch (error) {
    }

    // 2. Get user notifications
    try {
      const Notification = (await import('../models/notification.js')).default;
      
      const notifications = await Notification.find({ 
        recipient: userId,
        workspace: workspaceId
      })
        .populate('sender', 'name email avatar')
        .sort({ createdAt: -1 })
        .limit(50);

      overview.notifications.unread = notifications.filter(n => !n.isRead);
      overview.notifications.read = notifications.filter(n => n.isRead);
      overview.stats.unreadNotifications = overview.notifications.unread.length;
    } catch (error) {
    }

    // 3. Get recent activities
    try {
      const ActivityLog = (await import('../models/activityLog.js')).default;
      
      const activities = await ActivityLog.find({ 
        workspace: workspaceId,
        createdAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } // Last 7 days
      })
        .populate('actor', 'name email avatar')
        .populate('target', 'title name')
        .sort({ createdAt: -1 })
        .limit(20);

      overview.activities = activities.map(activity => ({
        _id: activity._id,
        type: 'activity',
        action: activity.action,
        targetType: activity.targetType,
        description: `${activity.action} ${activity.targetType.toLowerCase()}`,
        user: {
          _id: activity.actor._id,
          name: activity.actor.name,
          avatar: activity.actor.avatar
        },
        target: activity.target,
        timestamp: activity.createdAt,
        metadata: {
          changes: activity.changes,
          targetName: activity.targetName
        }
      }));

      overview.stats.recentActivities = activities.length;
    } catch (error) {
    }

    res.json({
      success: true,
      data: overview
    });
  } catch (error) {
    console.error("Error fetching workspace overview:", error);
    res.status(500).json({ error: "Failed to fetch workspace overview" });
  }
};

export default {
  createWorkspace,
  getUserWorkspaces,
  getWorkspace,
  updateWorkspace,
  deleteWorkspace,
  getWorkspaceMembers,
  addWorkspaceMember,
  updateWorkspaceMember,
  removeWorkspaceMember,
  getLastSelected,
  getWorkspaceTasks,
  getWorkspaceActivity,
};

