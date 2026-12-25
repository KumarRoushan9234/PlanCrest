import express from "express";
import { handleAuthError, requireSignin } from "../middlewares/index.js";
import { requireWorkspaceMember } from "../middlewares/permissions.js";
import { listen } from "../utils/live.js";

const router = express.Router();
const HEARTBEAT_MS = 25_000; // proxies close a connection that stays silent

/** One stream per open tab: chat messages, typing and project changes. */
router.get("/workspaces/:workspaceId/events", requireSignin, requireWorkspaceMember, (req, res) => {
  res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" });
  res.write('data: {"type":"connected"}\n\n');

  const stop = listen({
    workspaceId: String(req.workspace._id),
    userId: String(req.auth._id),
    onEvent: (event) => res.write(`data: ${JSON.stringify(event)}\n\n`),
    onDisconnect: () => res.end(),
  });
  const heartbeat = setInterval(() => res.write(": \n\n"), HEARTBEAT_MS);
  res.on("close", () => {
    clearInterval(heartbeat);
    stop();
  });
});
router.use(handleAuthError);

export default router;
