import { EventEmitter } from "node:events";

/**
 * Live updates for open tabs. In memory, so an event reaches the people
 * connected to this server process, which is why PlanCrest runs as one process.
 */
const bus = new EventEmitter();
bus.setMaxListeners(0); // one listener per open tab

/** Send an event to a workspace, or only to the user ids in `to`. */
export const announce = (workspaceId, event, to) => bus.emit("event", { workspaceId: String(workspaceId), event, to: to?.map(String) });

/** Close someone's live streams once they may no longer see them. */
export const disconnect = (userId, workspaceId) => bus.emit("disconnect", { userId: String(userId), workspaceId: workspaceId && String(workspaceId) });

export const listen = ({ workspaceId, userId, onEvent, onDisconnect }) => {
  const event = (message) => message.workspaceId === workspaceId && (!message.to || message.to.includes(userId)) && onEvent(message.event);
  const gone = (who) => who.userId === userId && (!who.workspaceId || who.workspaceId === workspaceId) && onDisconnect();
  bus.on("event", event);
  bus.on("disconnect", gone);
  return () => {
    bus.off("event", event);
    bus.off("disconnect", gone);
  };
};

/**
 * After a change inside a project, tell other tabs that have it open to reload it.
 * The event names the project and nothing else, so it reveals no content.
 */
export const announceProjectChanges = (req, res, next) => {
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    res.on("finish", () => {
      const workspaceId = req.project?.workspace?._id ?? req.project?.workspace;
      if (res.statusCode < 400 && workspaceId) announce(workspaceId, { type: "project_changed", projectId: String(req.project._id), tab: req.get("X-Tab") });
    });
  }
  next();
};
