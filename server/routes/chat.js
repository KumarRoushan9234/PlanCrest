import express from "express";
import {
  addMember,
  createChannel,
  deleteChannel,
  deleteMessage,
  getChannel,
  getTaskThread,
  listChannels,
  listMessages,
  openDirectMessage,
  readChannel,
  rememberChannel,
  removeMember,
  searchChannels,
  searchMessages,
  sendMessage,
  sendThreadMessage,
  togglePin,
  toggleReaction,
  typing,
  updateChannel,
  updateMessage,
} from "../controllers/chat.js";
import { handleAuthError, requireSignin } from "../middlewares/index.js";
import { requireWorkspaceMember } from "../middlewares/permissions.js";
import { requireChannelWorkspaceAccess, requireMessageAccess, requireTaskAccess } from "../middlewares/resourceAccess.js";

const router = express.Router();
router.use(requireSignin);

// requireWorkspaceMember checks the workspace; the controller checks the channel itself
router.route("/workspaces/:workspaceId/channels").all(requireWorkspaceMember).get(listChannels).post(createChannel);
router.get("/workspaces/:workspaceId/channels/search", requireWorkspaceMember, searchChannels);
router.get("/workspaces/:workspaceId/messages/search", requireWorkspaceMember, searchMessages);
router.post("/workspaces/:workspaceId/direct-messages", requireWorkspaceMember, openDirectMessage);

router.route("/channels/:channelId").all(requireChannelWorkspaceAccess).get(getChannel).patch(updateChannel).delete(deleteChannel);
router.route("/channels/:channelId/members").all(requireChannelWorkspaceAccess).post(addMember).delete(removeMember);
router.route("/channels/:channelId/messages").all(requireChannelWorkspaceAccess).get(listMessages).post(sendMessage);
router.put("/channels/:channelId/last-selected", requireChannelWorkspaceAccess, rememberChannel);
router.post("/channels/:channelId/read", requireChannelWorkspaceAccess, readChannel);
router.post("/channels/:channelId/typing", requireChannelWorkspaceAccess, typing);

router.route("/messages/:messageId").all(requireMessageAccess).patch(updateMessage).delete(deleteMessage);
router.post("/messages/:messageId/pin", requireMessageAccess, togglePin);
router.post("/messages/:messageId/reactions", requireMessageAccess, toggleReaction);

router.get("/tasks/:taskId/thread", requireTaskAccess, getTaskThread);
router.post("/tasks/:taskId/thread/messages", requireTaskAccess, sendThreadMessage);

router.use(handleAuthError);

export default router;
