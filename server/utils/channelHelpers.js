import ChatChannel from "../models/chatChannel.js";
import Project from "../models/project.js";
import ProjectMember from "../models/projectMember.js";
import WorkspaceMember from "../models/workspaceMember.js";

const activeUsers = (Model, query) => Model.find({ ...query, status: "active" }).distinct("user");

/** #general: everyone in the workspace */
export const createDefaultWorkspaceChannel = async (workspaceId, createdBy) => {
  const main = { workspace: workspaceId, category: "workspace", isDefault: true };
  const members = await activeUsers(WorkspaceMember, { workspace: workspaceId });
  return (await ChatChannel.findOne(main)) || ChatChannel.create({ ...main, name: "general", prefix: "general", type: "public", members: members.length ? members : [createdBy], createdBy });
};

/** The project's own channel: the people in the project */
export const createDefaultChannels = async (projectId, workspaceId, createdBy) => {
  const project = await Project.findById(projectId).select("key").lean();
  const main = { project: projectId, category: "project", isDefault: true };
  const members = await activeUsers(ProjectMember, { project: projectId });
  return (await ChatChannel.findOne(main)) || ChatChannel.create({ ...main, name: `general-${project.key}`, prefix: "general", type: "public", workspace: workspaceId, members: members.length ? members : [createdBy], createdBy });
};

export const joinProjectChannels = (projectId, userIds) => ChatChannel.updateMany({ project: projectId, category: "project" }, { $addToSet: { members: { $each: userIds } } });

/** Someone left the project or workspace. Their messages stay. */
export const leaveChannels = (scope, userId) => ChatChannel.updateMany(scope, { $pull: { members: userId, unreadCounts: { user: userId } } });
