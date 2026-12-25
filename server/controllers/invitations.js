import { nanoid } from "nanoid";
import ChatChannel from "../models/chatChannel.js";
import User from "../models/user.js";
import Workspace from "../models/workspace.js";
import WorkspaceInvitation from "../models/workspaceInvitation.js";
import WorkspaceMember from "../models/workspaceMember.js";
import { publicUrl } from "../config/env.js";
import { isEmail, normalizeEmail } from "../utils/accounts.js";
import { sendInvitationAcceptedEmail } from "../utils/emailTemplates.js";
import { updateLastSelectedWorkspace } from "../utils/lastSelected.js";
import { isEmailConfigured, messageEmail, sendSimpleEmail } from "../utils/mailService.js";
import { HttpError } from "../utils/workspaceAccess.js";

const INVITE_DAYS = 14;
export const MEMBER_ROLES = ["admin", "employee", "client"];

const fail = (res, error) => {
  if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
  console.error("Invitation failed:", error);
  return res.status(500).json({ error: "Something went wrong with the invitation" });
};

const inviteUrl = (token) => `${publicUrl()}/invite/${token}`;

/** Put someone in a workspace, or bring them back, and into its shared channels. */
export const joinWorkspace = async ({ workspaceId, userId, role, invitedBy }) => {
  const member = await WorkspaceMember.findOneAndUpdate(
    { workspace: workspaceId, user: userId },
    { $set: { role, status: "active", joinedAt: new Date(), invitedBy } },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  );
  await ChatChannel.updateMany({ workspace: workspaceId, category: "workspace" }, { $addToSet: { members: userId } });
  return member;
};

/** POST /api/workspaces/:workspaceId/invite */
export const inviteToWorkspace = async (req, res) => {
  try {
    const { workspace } = req;
    const email = normalizeEmail(req.body.email);
    const role = req.body.role === "member" ? "employee" : req.body.role || "employee";
    const message = String(req.body.message || "").trim().slice(0, 500);

    if (!isEmail(email)) throw new HttpError(400, "Enter a valid email address");
    if (!MEMBER_ROLES.includes(role)) throw new HttpError(400, "Role must be admin, employee or client");
    if (role === "admin" && !req.isWorkspaceOwner) throw new HttpError(403, "Only the workspace owner can invite admins");

    const existing = await User.findOne({ email }).select("_id").lean();
    if (existing && (await WorkspaceMember.exists({ workspace: workspace._id, user: existing._id, status: "active" }))) {
      throw new HttpError(400, "They're already in this workspace");
    }
    const pending = { workspace: workspace._id, email, status: "pending" };
    await WorkspaceInvitation.updateMany({ ...pending, expiresAt: { $lte: new Date() } }, { status: "expired" });
    if (await WorkspaceInvitation.exists(pending)) throw new HttpError(400, "They already have an invitation. Copy its link from the Team page.");

    const token = nanoid(32);
    await WorkspaceInvitation.create({
      workspace: workspace._id,
      email,
      role,
      message,
      token,
      invitedBy: req.auth._id,
      expiresAt: new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
    });

    const url = inviteUrl(token);
    let emailed = false;
    if (isEmailConfigured()) {
      const inviter = await User.findById(req.auth._id).select("name").lean();
      ({ success: emailed } = await sendSimpleEmail({
        to: email,
        subject: `${inviter.name} invited you to ${workspace.name}`,
        html: messageEmail({
          heading: `Join ${workspace.name}`,
          lines: [`${inviter.name} invited you to work together in PlanCrest.`, message && `“${message}”`].filter(Boolean),
          button: { label: "Accept invitation", url },
        }),
        text: `${inviter.name} invited you to ${workspace.name}.${message ? `\n\n${message}` : ""}\n\nAccept: ${url}`,
      }));
    }
    res.status(201).json({ success: true, data: { email, role, token, inviteUrl: url, emailed } });
  } catch (error) {
    fail(res, error);
  }
};

/** GET /api/workspaces/:workspaceId/invitations */
export const getWorkspaceInvitations = async (req, res) => {
  try {
    const invitations = await WorkspaceInvitation.find({ workspace: req.params.workspaceId, status: "pending", expiresAt: { $gt: new Date() } })
      .populate("invitedBy", "name email avatar")
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, data: invitations.map((i) => ({ ...i, inviteUrl: inviteUrl(i.token) })) });
  } catch (error) {
    fail(res, error);
  }
};

/** DELETE /api/workspaces/:workspaceId/invitations/:invitationId */
export const cancelInvitation = async (req, res) => {
  try {
    const cancelled = await WorkspaceInvitation.findOneAndUpdate(
      { _id: req.params.invitationId, workspace: req.params.workspaceId, status: "pending" },
      { status: "cancelled" }
    );
    if (!cancelled) throw new HttpError(404, "Invitation not found");
    res.json({ success: true, message: "Invitation cancelled" });
  } catch (error) {
    fail(res, error);
  }
};

const openInvitation = async (token) => {
  const invitation = await WorkspaceInvitation.findOne({ token: String(token) });
  if (!invitation) throw new HttpError(404, "Invitation not found");
  if (invitation.status !== "pending") throw new HttpError(400, `Invitation already ${invitation.status}`);
  if (invitation.expiresAt < new Date()) {
    invitation.status = "expired";
    await invitation.save();
    throw new HttpError(400, "Invitation has expired");
  }
  return invitation;
};

/** The invitation, if it was sent to the person who is signed in. */
const ownInvitation = async (token, userId) => {
  const invitation = await openInvitation(token);
  const [user, workspace] = await Promise.all([User.findById(userId), Workspace.findById(invitation.workspace)]);
  if (!workspace) throw new HttpError(404, "Workspace not found");
  if (user?.email !== invitation.email) throw new HttpError(403, "This invitation is for a different email address");
  return { invitation, user, workspace };
};

export const acceptFor = async (token, userId) => {
  const { invitation, user, workspace } = await ownInvitation(token, userId);
  const current = await WorkspaceMember.findOne({ workspace: workspace._id, user: userId });
  const alreadyIn = current?.status === "active";
  // An invitation never changes the role of someone who is already in
  const member = alreadyIn ? current : await joinWorkspace({ workspaceId: workspace._id, userId, role: invitation.role === "member" ? "employee" : invitation.role, invitedBy: invitation.invitedBy });

  invitation.set({ status: "accepted", acceptedBy: userId, acceptedAt: new Date() });
  await invitation.save();
  await updateLastSelectedWorkspace(userId, { id: workspace._id, name: workspace.name });

  if (!alreadyIn && isEmailConfigured()) {
    const owner = await User.findById(workspace.owner);
    if (owner) sendInvitationAcceptedEmail({ workspace, owner, newMember: user, role: member.role }).catch((error) => console.error("Email not sent:", error.message));
  }
  return { workspaceId: workspace._id, workspace: { _id: workspace._id, name: workspace.name, slug: workspace.slug }, member: { _id: member._id, role: member.role, joinedAt: member.joinedAt } };
};

/** POST /api/invitations/accept/:token */
export const acceptInvitation = async (req, res) => {
  try {
    res.json({ success: true, message: "Invitation accepted successfully", data: await acceptFor(req.params.token, req.auth._id) });
  } catch (error) {
    fail(res, error);
  }
};

/** PUT /api/invitations/:token { action: "accept" | "decline" } */
export const respondToInvitation = async (req, res) => {
  try {
    const { action } = req.body;
    if (action === "accept") return res.json({ success: true, message: "Invitation accepted successfully", data: await acceptFor(req.params.token, req.auth._id) });
    if (action !== "decline") throw new HttpError(400, "Action must be accept or decline");
    const { invitation, workspace } = await ownInvitation(req.params.token, req.auth._id);
    invitation.set({ status: "declined", declinedBy: req.auth._id, declinedAt: new Date() });
    await invitation.save();
    return res.json({ success: true, message: "Invitation declined", data: { workspace: { _id: workspace._id, name: workspace.name } } });
  } catch (error) {
    return fail(res, error);
  }
};

/** GET /api/invitations/details/:token (no sign-in: the link itself is the secret) */
export const getInvitationDetails = async (req, res) => {
  try {
    const invitation = await openInvitation(req.params.token);
    await invitation.populate([{ path: "workspace", select: "name description slug" }, { path: "invitedBy", select: "name" }]);
    const { _id, email, role, message, expiresAt, workspace, invitedBy } = invitation;
    const hasAccount = Boolean(await User.exists({ email, isVerified: true }));
    res.json({ success: true, data: { invitation: { _id, email, role, message, expiresAt, workspace, invitedBy, hasAccount } } });
  } catch (error) {
    fail(res, error);
  }
};
