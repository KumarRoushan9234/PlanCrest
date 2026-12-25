import mongoose from "mongoose";
import Attachment from "../models/attachment.js";
import ChatChannel from "../models/chatChannel.js";
import ChatMessage from "../models/chatMessage.js";
import ChatThread from "../models/chatThread.js";
import ProjectMember from "../models/projectMember.js";
import Task from "../models/task.js";
import User from "../models/user.js";
import { addUnread, canOpenChannel, channelPeople, markRead, threadReaders, visibleChannels, workspacePeople } from "../utils/chatHelpers.js";
import { canOpenFile } from "../utils/fileAccess.js";
import { updateLastSelectedChannel } from "../utils/lastSelected.js";
import { announce } from "../utils/live.js";
import { createNotification } from "../utils/notificationHelpers.js";
import { attachmentFields } from "../utils/storage.js";
import { contains } from "../utils/text.js";
import { HttpError, assertProjectAccess, getWorkspaceAccess } from "../utils/workspaceAccess.js";

const PERSON = "name email avatar status lastActive";
const MAX_MESSAGE = 10_000;
const MAX_FILES = 20;
const EDIT_WINDOW_MS = 5 * 60 * 1000;
const PAGE = 50;

/** Chat's answers carry their reason in `message`. */
export const respond = (fn, status = 200) => async (req, res, next) => {
  try {
    res.status(status).json({ success: true, data: await fn(req) });
  } catch (error) {
    if (error instanceof HttpError) return res.status(error.status).json({ success: false, message: error.message, error: error.message });
    if (error.name === "ValidationError") return res.status(400).json({ success: false, message: Object.values(error.errors)[0].message });
    return next(error);
  }
};

// ── Channels ────────────────────────────────────────────────────────────────

const withPeople = (query) =>
  query.populate("members", PERSON).populate("participants", PERSON).populate("project", "name key").populate("createdBy", "name avatar").populate("lastMessageBy", "name avatar");

/** A channel as one person sees it: their own unread count, nobody else's. */
const forUser = (channel, userId) => {
  const { unreadCounts, ...rest } = channel.toObject ? channel.toObject() : channel;
  const mine = unreadCounts?.find((u) => String(u.user) === String(userId));
  return { ...rest, unreadCount: mine?.count || 0, lastReadAt: mine?.lastReadAt || null };
};

const openChannel = async (req) => {
  const { channelId } = req.params;
  const channel = mongoose.isValidObjectId(channelId) ? await ChatChannel.findById(channelId) : null;
  if (!(await canOpenChannel(channel, req.auth._id))) throw new HttpError(404, "Channel not found");
  return channel;
};

const describe = async (id, userId) => forUser(await withPeople(ChatChannel.findById(id)), userId);

const cleanName = (name) => String(name || "").trim().replace(/^#+/, "").slice(0, 80);

const memberAccess = (req) => getWorkspaceAccess(req.params.workspaceId, req.auth._id);

export const listChannels = respond(async (req) => {
  const { workspaceId } = req.params;
  const channels = await withPeople(ChatChannel.find(await visibleChannels(workspaceId, req.auth._id, await memberAccess(req)))).sort({ lastMessageAt: -1, createdAt: -1 });
  return channels.map((channel) => forUser(channel, req.auth._id));
});

export const searchChannels = respond(async (req) => {
  const { workspaceId } = req.params;
  const visible = await visibleChannels(workspaceId, req.auth._id, await memberAccess(req));
  const query = contains(req.query.query);
  const channels = await withPeople(ChatChannel.find({ $and: [visible, { $or: [{ name: query }, { description: query }] }] })).limit(PAGE);
  return channels.map((channel) => forUser(channel, req.auth._id));
});

export const createChannel = respond(async (req) => {
  const { workspaceId } = req.params;
  const userId = String(req.auth._id);
  const { category, projectId, description } = req.body;
  const name = cleanName(req.body.name);
  if (!name) throw new HttpError(400, "A channel needs a name");
  const access = await memberAccess(req);
  if (access.role === "client") throw new HttpError(403, "Clients can't create channels");

  let people;
  if (category === "workspace") people = await workspacePeople(workspaceId);
  else if (category === "project") {
    await assertProjectAccess(workspaceId, projectId, userId, access);
    people = await ProjectMember.find({ project: projectId, status: "active" }).distinct("user");
  } else if (category === "feature") {
    const chosen = (Array.isArray(req.body.members) ? req.body.members : []).filter((id) => mongoose.isValidObjectId(id));
    people = await workspacePeople(workspaceId, chosen);
  } else throw new HttpError(400, "Choose who is in the channel");

  const channel = await ChatChannel.create({
    name,
    description,
    category,
    type: req.body.type === "private" ? "private" : "public",
    workspace: workspaceId,
    project: category === "project" ? projectId : undefined,
    members: [...new Set([userId, ...people.map(String)])],
    createdBy: userId,
  });
  announce(workspaceId, { type: "channels_changed" }, channelPeople(channel));
  return describe(channel._id, userId);
}, 201);

export const openDirectMessage = respond(async (req) => {
  const { workspaceId } = req.params;
  const me = String(req.auth._id);
  const other = String(req.body.userId);
  if (me === other) throw new HttpError(400, "Choose someone else");
  if (!mongoose.isValidObjectId(other) || !(await workspacePeople(workspaceId, [other])).length) throw new HttpError(404, "They aren't in this workspace");
  let channel = await ChatChannel.findOne({ workspace: workspaceId, category: "direct", participants: { $all: [me, other] } });
  if (!channel) {
    channel = await ChatChannel.create({ name: "Direct message", category: "direct", type: "direct", workspace: workspaceId, participants: [me, other], members: [me, other], createdBy: me });
    announce(workspaceId, { type: "channels_changed" }, [other]);
  }
  return describe(channel._id, me);
});

export const getChannel = respond(async (req) => describe((await openChannel(req))._id, req.auth._id));

const canManage = async (channel, userId) => String(channel.createdBy) === String(userId) || (await getWorkspaceAccess(channel.workspace, userId)).isManager;

export const updateChannel = respond(async (req) => {
  const channel = await openChannel(req);
  if (channel.category === "direct") throw new HttpError(400, "A conversation has no settings");
  if (!channelPeople(channel).includes(String(req.auth._id)) && !(await canManage(channel, req.auth._id))) throw new HttpError(403, "Join the channel to change it");
  const { name, description, topic } = req.body;
  if (name !== undefined) channel.name = cleanName(name);
  if (description !== undefined) channel.description = description;
  if (topic !== undefined) channel.topic = topic;
  await channel.save();
  announce(channel.workspace, { type: "channels_changed" }, channelPeople(channel));
  return describe(channel._id, req.auth._id);
});

export const deleteChannel = respond(async (req) => {
  const channel = await openChannel(req);
  if (channel.isDefault || channel.category === "direct") throw new HttpError(400, "This channel can't be deleted");
  if (!(await canManage(channel, req.auth._id))) throw new HttpError(403, "Only its creator or an admin can delete a channel");
  channel.set({ isArchived: true, archivedAt: new Date() });
  await channel.save();
  announce(channel.workspace, { type: "channels_changed" }, channelPeople(channel));
  return { _id: channel._id };
});

export const addMember = respond(async (req) => {
  const channel = await openChannel(req);
  const { userId } = req.body;
  if (channel.category === "direct") throw new HttpError(400, "Start a channel to talk with more people");
  if (!channelPeople(channel).includes(String(req.auth._id)) && !(await canManage(channel, req.auth._id))) throw new HttpError(403, "Join the channel to add people");
  if (!mongoose.isValidObjectId(userId) || !(await workspacePeople(channel.workspace, [userId])).length) throw new HttpError(404, "They aren't in this workspace");
  await ChatChannel.updateOne({ _id: channel._id }, { $addToSet: { members: userId } });
  announce(channel.workspace, { type: "channels_changed" }, [userId]);
  return describe(channel._id, req.auth._id);
});

/** Remove someone, or leave */
export const removeMember = respond(async (req) => {
  const channel = await openChannel(req);
  const userId = String(req.body.userId);
  if (channel.category === "direct") throw new HttpError(400, "You can't leave a conversation");
  if (userId !== String(req.auth._id) && !(await canManage(channel, req.auth._id))) throw new HttpError(403, "Only the channel's creator or an admin can remove people");
  await ChatChannel.updateOne({ _id: channel._id }, { $pull: { members: userId, unreadCounts: { user: userId } } });
  announce(channel.workspace, { type: "channels_changed" }, [userId]);
  return describe(channel._id, req.auth._id);
});

export const rememberChannel = respond(async (req) => {
  const channel = await openChannel(req);
  await updateLastSelectedChannel(req.auth._id, { id: channel._id, name: channel.name, workspaceId: String(channel.workspace) });
  return { _id: channel._id };
});

export const readChannel = respond(async (req) => {
  await markRead((await openChannel(req))._id, req.auth._id);
  return {};
});

export const typing = respond(async (req) => {
  const channel = await openChannel(req);
  const user = await User.findById(req.auth._id).select("name").lean();
  announce(channel.workspace, { type: "typing", channelId: String(channel._id), userId: String(user._id), userName: user.name }, channelPeople(channel));
  return {};
});

// ── Messages ────────────────────────────────────────────────────────────────

const full = (query) =>
  query
    .populate("sender", PERSON)
    .populate("mentions", "name")
    .populate("taskMentions", "title taskKey")
    .populate("reactions.users", "name")
    .populate("attachments", "filename originalName mimeType size bytes url thumbnailUrl");

const readContent = (value) => {
  const content = String(value || "").trim();
  if (content.length > MAX_MESSAGE) throw new HttpError(400, `Messages can have up to ${MAX_MESSAGE} characters`);
  return content;
};

/** People written as @Full Name, out of those who can read the message. */
const findMentions = async (content, readers) => {
  if (!content.includes("@")) return [];
  const text = content.toLowerCase();
  const people = await User.find({ _id: { $in: readers } }).select("name notificationSettings").lean();
  return people.filter((p) => text.includes(`@${p.name.toLowerCase()}`));
};

/** Bells ring for direct messages and mentions. Everything else is an unread count. */
const notify = async ({ message, senderId, people, title, link, workspace, project, type }) => {
  const sender = await User.findById(senderId).select("name").lean();
  const text = `${sender?.name || "Someone"}: ${message.content || "Sent a file"}`;
  await Promise.allSettled(
    people
      .filter((id) => id !== String(senderId))
      .map((recipient) => createNotification({ recipient, recipientModel: "User", sender: senderId, senderModel: "User", type, title: title(sender?.name || "Someone"), message: text.slice(0, 140), link, relatedTo: { model: "ChatMessage", id: message._id }, workspace, project }))
  );
};

const wantsMentions = (person) => person.notificationSettings?.inApp?.mentions !== false;

export const listMessages = respond(async (req) => {
  const channel = await openChannel(req);
  const query = { channel: channel._id, isDeleted: { $ne: true } };
  const before = new Date(req.query.before);
  if (!Number.isNaN(+before)) query.createdAt = { $lt: before };
  const messages = await full(ChatMessage.find(query)).sort({ createdAt: -1 }).limit(Math.min(Number(req.query.limit) || PAGE, 200));
  await markRead(channel._id, req.auth._id);
  return messages.reverse();
});

export const sendMessage = respond(async (req) => {
  const channel = await openChannel(req);
  const userId = String(req.auth._id);
  const content = readContent(req.body.content);
  const files = [];
  for (const attachment of (Array.isArray(req.body.attachments) ? req.body.attachments : []).slice(0, MAX_FILES)) {
    const fields = await attachmentFields(attachment, (file) => canOpenFile(file, userId));
    if (!fields) throw new HttpError(400, "That file can't be attached");
    files.push(fields);
  }
  if (!content && !files.length) throw new HttpError(400, "Write a message first");

  // Writing in an open channel joins it, so replies reach you
  if (!channelPeople(channel).includes(userId)) {
    await ChatChannel.updateOne({ _id: channel._id }, { $addToSet: { members: userId } });
    channel.members.push(userId);
  }
  const people = channelPeople(channel);
  const readers = channel.type === "public" && !channel.project ? await workspacePeople(channel.workspace) : people;
  const mentioned = await findMentions(content, readers);

  const message = new ChatMessage({ channel: channel._id, sender: userId, content, contentFormat: "markdown", mentions: mentioned.map((p) => p._id), type: files.length ? "file" : "text" });
  if (files.length) {
    const saved = await Attachment.insertMany(files.map((fields) => ({ ...fields, attachedTo: { model: "ChatMessage", id: message._id }, project: channel.project, workspace: channel.workspace, uploadedBy: userId })));
    message.attachments = saved.map((a) => a._id);
  }
  await message.save();
  await Promise.all([ChatChannel.updateOne({ _id: channel._id }, { lastMessageAt: message.createdAt, lastMessageBy: userId }), addUnread(channel, userId)]);

  const saved = await full(ChatMessage.findById(message._id));
  announce(channel.workspace, { type: "new_message", channelId: String(channel._id), message: saved }, people);

  const direct = channel.category === "direct";
  notify({
    message,
    senderId: userId,
    people: direct ? people : mentioned.filter(wantsMentions).map((p) => String(p._id)),
    type: direct ? "chat_message" : "mention",
    title: (name) => (direct ? name : `${name} mentioned you in ${channel.name}`),
    link: `/chat?channel=${channel._id}`,
    workspace: channel.workspace,
    project: channel.project,
  }).catch((error) => console.error("Chat notification failed:", error.message));
  return saved;
}, 201);

/** requireMessageAccess has checked this person can read the message, and found who else can. */
const announceUpdate = async (req, message) => {
  const saved = await full(ChatMessage.findById(message._id));
  announce(req.workspace._id, { type: "message_updated", channelId: message.channel && String(message.channel), taskId: req.messageTask, message: saved }, req.messageReaders);
  return saved;
};

const myMessage = async (req) => {
  const message = await ChatMessage.findOne({ _id: req.params.messageId, isDeleted: { $ne: true } });
  if (!message) throw new HttpError(404, "Message not found");
  if (String(message.sender) !== String(req.auth._id)) throw new HttpError(403, "You can only change your own messages");
  return message;
};

export const updateMessage = respond(async (req) => {
  const message = await myMessage(req);
  if (Date.now() - message.createdAt > EDIT_WINDOW_MS) throw new HttpError(403, "Messages can be edited for 5 minutes");
  const content = readContent(req.body.content);
  if (!content) throw new HttpError(400, "A message can't be empty");
  message.set({ content, isEdited: true, editedAt: new Date() });
  await message.save();
  return announceUpdate(req, message);
});

export const deleteMessage = respond(async (req) => {
  const message = await myMessage(req);
  message.set({ isDeleted: true, deletedAt: new Date(), content: "Message deleted", attachments: [], reactions: [], isPinned: false });
  await message.save();
  return announceUpdate(req, message);
});

export const togglePin = respond(async (req) => {
  const message = await ChatMessage.findById(req.params.messageId);
  message.set({ isPinned: !message.isPinned, pinnedBy: req.auth._id });
  await message.save();
  return announceUpdate(req, message);
});

export const toggleReaction = respond(async (req) => {
  const emoji = String(req.body.emoji || "");
  if (!/^\p{Extended_Pictographic}[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f]*$/u.test(emoji) || emoji.length > 20) throw new HttpError(400, "That isn't an emoji");
  const message = await ChatMessage.findById(req.params.messageId);
  const me = String(req.auth._id);
  const reaction = message.reactions.find((r) => r.emoji === emoji);
  if (!reaction) message.reactions.push({ emoji, users: [me], count: 1 });
  else {
    const without = reaction.users.filter((id) => String(id) !== me);
    reaction.users = without.length < reaction.users.length ? without : [...reaction.users, me];
    reaction.count = reaction.users.length;
    if (!reaction.count) message.reactions.pull(reaction._id);
  }
  await message.save();
  return announceUpdate(req, message);
});

export const searchMessages = respond(async (req) => {
  const { workspaceId } = req.params;
  const { query, channelId, hasFiles } = req.query;
  const channels = await ChatChannel.find(await visibleChannels(workspaceId, req.auth._id, await memberAccess(req))).distinct("_id");
  const filter = { isDeleted: { $ne: true }, channel: channelId ? channels.find((id) => String(id) === channelId) ?? null : { $in: channels } };
  if (query) filter.content = contains(query);
  if (hasFiles === "true") filter["attachments.0"] = { $exists: true };
  return full(ChatMessage.find(filter)).populate("channel", "name category").sort({ createdAt: -1 }).limit(PAGE);
});

// ── Task discussions ────────────────────────────────────────────────────────

const taskThread = async (req) => {
  const { taskId } = req.params;
  const existing = await ChatThread.findOne({ task: taskId });
  if (existing) return existing;
  const task = await Task.findById(taskId).select("title project").lean();
  if (!task) throw new HttpError(404, "Task not found");
  const thread = await ChatThread.findOneAndUpdate(
    { task: taskId },
    { $setOnInsert: { project: task.project, title: `Discussion: ${task.title}`.slice(0, 200), createdBy: req.auth._id, participants: [req.auth._id] } },
    { upsert: true, returnDocument: "after" }
  );
  await Task.updateOne({ _id: taskId }, { chatThread: thread._id });
  return thread;
};

const threadMessages = (thread) => full(ChatMessage.find({ thread: thread._id, isDeleted: { $ne: true } })).sort({ createdAt: 1 }).limit(500);

export const getTaskThread = respond(async (req) => {
  const thread = await taskThread(req);
  return { thread, messages: await threadMessages(thread) };
});

export const sendThreadMessage = respond(async (req) => {
  const content = readContent(req.body.content);
  if (!content) throw new HttpError(400, "Write a message first");
  const thread = await taskThread(req);
  const userId = String(req.auth._id);
  const workspace = req.project.workspace._id;
  const readers = await threadReaders(req.project);
  const mentioned = await findMentions(content, readers);
  const message = await ChatMessage.create({ thread: thread._id, sender: userId, content, contentFormat: "markdown", mentions: mentioned.map((p) => p._id) });
  await ChatThread.updateOne({ _id: thread._id }, { $set: { lastMessageAt: message.createdAt, lastMessageBy: userId }, $inc: { messageCount: 1 }, $addToSet: { participants: userId } });

  const saved = await full(ChatMessage.findById(message._id));
  announce(workspace, { type: "new_message", taskId: String(req.params.taskId), message: saved }, readers);
  notify({
    message,
    senderId: userId,
    people: mentioned.filter(wantsMentions).map((p) => String(p._id)),
    type: "mention",
    title: (name) => `${name} mentioned you in a task`,
    link: `/project/${req.project._id}/task/${req.params.taskId}`,
    workspace,
    project: req.project._id,
  }).catch((error) => console.error("Chat notification failed:", error.message));
  return saved;
}, 201);
