import Attachment from "../models/attachment.js";
import ChatChannel from "../models/chatChannel.js";
import ChatMessage from "../models/chatMessage.js";
import { canOpenChannel } from "./chatHelpers.js";
import { HttpError, assertProjectAccess, getWorkspaceAccess } from "./workspaceAccess.js";

const canSee = async (attachment, userId) => {
  try {
    const access = await getWorkspaceAccess(attachment.workspace, userId);
    if (attachment.attachedTo.model === "ChatMessage") {
      const message = await ChatMessage.findById(attachment.attachedTo.id).select("channel").lean();
      const channel = message && (await ChatChannel.findById(message.channel).lean());
      return canOpenChannel(channel, userId);
    }
    if (attachment.project) await assertProjectAccess(attachment.workspace, attachment.project, userId, access);
    return true;
  } catch (error) {
    if (error instanceof HttpError) return false;
    throw error;
  }
};

/** A file opens for whoever uploaded it and for anyone who can see a place it is attached to. */
export const canOpenFile = async (file, userId) => {
  if (file.kind === "avatar" || String(file.uploadedBy) === String(userId)) return true;
  const attachments = await Attachment.find({ url: file.url, isDeleted: { $ne: true } }).select("attachedTo project workspace").lean();
  for (const attachment of attachments) {
    if (await canSee(attachment, userId)) return true;
  }
  return false;
};
