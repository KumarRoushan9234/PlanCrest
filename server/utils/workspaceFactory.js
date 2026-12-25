import { nanoid } from "nanoid";
import Workspace from "../models/workspace.js";
import WorkspaceMember from "../models/workspaceMember.js";
import { createDefaultWorkspaceChannel } from "./channelHelpers.js";
import { updateLastSelectedWorkspace } from "./lastSelected.js";

/** A workspace with its owner as a member and a first channel. */
export const createWorkspaceFor = async (userId, { name, description, companyInfo }) => {
  const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${nanoid(6)}`;
  const workspace = await Workspace.create({ name, slug, description, companyInfo, owner: userId });
  await WorkspaceMember.create({ workspace: workspace._id, user: userId, role: "owner", status: "active", joinedAt: new Date() });
  // Neither of these is worth losing the workspace over
  await createDefaultWorkspaceChannel(workspace._id, userId).catch((error) => console.error("Default channel not created:", error.message));
  await updateLastSelectedWorkspace(userId, { id: workspace._id, name: workspace.name });
  return workspace;
};
