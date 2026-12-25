import mongoose from "mongoose";
import ChatChannel from "../models/chatChannel.js";
import ProjectMember from "../models/projectMember.js";
import WorkspaceMember from "../models/workspaceMember.js";
import { getAccessibleProjectIds, getWorkspaceAccess } from "./workspaceAccess.js";

const same = (a, b) => String(a?._id ?? a) === String(b);

export const channelPeople = (channel) => [...new Set([...(channel.members || []), ...(channel.participants || [])].map((id) => String(id?._id ?? id)))];

/**
 * The channels someone may open: those they are in, and the workspace's open
 * ones. A project's channel follows its project, and clients only see channels
 * they were added to.
 */
export const visibleChannels = async (workspaceId, userId, access) => {
  const mine = [{ members: userId }, { participants: userId }, { createdBy: userId }];
  if (access.role !== "client") mine.push({ type: "public", project: { $in: [null, ...(await getAccessibleProjectIds(workspaceId, userId, access))] } });
  return { workspace: workspaceId, isArchived: { $ne: true }, $or: mine };
};

export const canOpenChannel = async (channel, userId) => {
  if (!channel || channel.isArchived) return false;
  try {
    const access = await getWorkspaceAccess(channel.workspace, userId);
    if (same(channel.createdBy, userId) || channelPeople(channel).includes(String(userId))) return true;
    if (channel.type !== "public") return false;
    return Boolean(await ChatChannel.exists({ _id: channel._id, ...(await visibleChannels(channel.workspace, userId, access)) }));
  } catch {
    return false; // not in the workspace
  }
};

/** Of these user ids, the ones who are active in the workspace. */
export const workspacePeople = async (workspaceId, ids) => {
  const query = { workspace: workspaceId, status: "active" };
  if (ids) query.user = { $in: ids };
  return (await WorkspaceMember.find(query).distinct("user")).map(String);
};

/** Counts live on the channel and change one at a time, so two messages at once both count. */
export const addUnread = async (channel, senderId) => {
  const people = channelPeople(channel).filter((id) => id !== String(senderId));
  if (!people.length) return;
  // Everyone needs a counter before it can go up, or a message sent meanwhile is lost
  const counted = new Set((channel.unreadCounts || []).map((u) => String(u.user)));
  for (const user of people.filter((id) => !counted.has(id))) {
    await ChatChannel.updateOne({ _id: channel._id, "unreadCounts.user": { $ne: user } }, { $push: { unreadCounts: { user, count: 0 } } });
  }
  await ChatChannel.updateOne({ _id: channel._id }, { $inc: { "unreadCounts.$[person].count": 1 } }, { arrayFilters: [{ "person.user": { $in: people.map((id) => mongoose.Types.ObjectId.createFromHexString(id)) } }] });
};

export const markRead = async (channelId, userId) => {
  const lastReadAt = new Date();
  const { matchedCount } = await ChatChannel.updateOne({ _id: channelId, "unreadCounts.user": userId }, { $set: { "unreadCounts.$.count": 0, "unreadCounts.$.lastReadAt": lastReadAt } });
  if (!matchedCount) await ChatChannel.updateOne({ _id: channelId, "unreadCounts.user": { $ne: userId } }, { $push: { unreadCounts: { user: userId, count: 0, lastReadAt } } });
};

/** Who can read a task's discussion: the project's people, and the workspace's owner and admins. */
export const threadReaders = async (project) => {
  const [people, managers, everyone] = await Promise.all([
    ProjectMember.find({ project: project._id, status: "active" }).distinct("user"),
    WorkspaceMember.find({ workspace: project.workspace._id, status: "active", role: { $in: ["owner", "admin"] } }).distinct("user"),
    workspacePeople(project.workspace._id),
  ]);
  const active = new Set([...everyone, String(project.workspace.owner)]);
  return [...new Set([...people, ...managers, project.workspace.owner].map(String))].filter((id) => active.has(id));
};
