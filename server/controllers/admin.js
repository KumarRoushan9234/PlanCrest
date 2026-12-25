import fs from "node:fs";
import mongoose from "mongoose";
import Project from "../models/project.js";
import Task from "../models/task.js";
import User from "../models/user.js";
import Workspace from "../models/workspace.js";
import WorkspaceMember from "../models/workspaceMember.js";
import { publicUrl } from "../config/env.js";
import { apiBaseUrl, redirectUri } from "../integrations/registry.js";
import { createSignInLink, isEmail, normalizeEmail, sendSignInLink, unusablePassword } from "../utils/accounts.js";
import { writeBackup } from "../utils/backup.js";
import { encrypt } from "../utils/crypto.js";
import { FEATURES, cleanFeatureKeys } from "../utils/features.js";
import { getInstance, isSetInEnv, updateInstance } from "../utils/instance.js";
import { disconnect } from "../utils/live.js";
import { isEmailConfigured } from "../utils/mailService.js";
import { SERVICES } from "../utils/services.js";
import { storageUsed } from "../utils/storage.js";
import { HttpError } from "../utils/workspaceAccess.js";
import { MEMBER_ROLES, joinWorkspace } from "./invitations.js";

const { version } = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const DOMAIN_RE = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const MAX_SERVICE_VALUE = 2000;

/** Run a handler, turning HttpError into its status and everything else over to the error handler. */
export const handle = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (error) {
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
    return next(error);
  }
};

const person = (user, workspaces = []) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  avatar: user.avatar,
  admin: user.role === "admin",
  status: user.deactivatedAt ? "deactivated" : user.signInToken && !user.isVerified ? "invited" : "active",
  lastActive: user.isVerified ? user.lastActive : null,
  workspaces,
});

/** GET /api/admin/people */
export const listPeople = async (req, res) => {
  const [users, memberships, workspaces] = await Promise.all([
    User.find().select("name email avatar role deactivatedAt signInToken isVerified lastActive").sort({ name: 1 }).lean(),
    WorkspaceMember.find({ status: "active" }).select("user workspace role").lean(),
    Workspace.find({ status: "active" }).select("name").sort({ createdAt: 1 }).lean(),
  ]);
  const names = new Map(workspaces.map((w) => [String(w._id), w.name]));
  const byUser = Map.groupBy(memberships.filter((m) => names.has(String(m.workspace))), (m) => String(m.user));
  res.json({
    people: users.map((u) => person(u, (byUser.get(String(u._id)) || []).map((m) => ({ _id: m.workspace, name: names.get(String(m.workspace)), role: m.role })))),
    workspaces,
  });
};

/** POST /api/admin/people: an account with a link its owner uses to choose a password */
export const createPerson = async (req, res) => {
  const name = String(req.body.name || "").trim().slice(0, 100);
  const email = normalizeEmail(req.body.email);
  const { workspaceId, role = "employee" } = req.body;
  if (!name) throw new HttpError(400, "Enter their name");
  if (!isEmail(email)) throw new HttpError(400, "Enter a valid email address");
  if (await User.exists({ email })) throw new HttpError(400, "Someone already uses that email address");

  let workspace = null;
  if (workspaceId) {
    if (!MEMBER_ROLES.includes(role)) throw new HttpError(400, "Role must be admin, employee or client");
    workspace = mongoose.isValidObjectId(workspaceId) && (await Workspace.findOne({ _id: workspaceId, status: "active" }).select("name").lean());
    if (!workspace) throw new HttpError(404, "Workspace not found");
  }

  const user = await User.create({ name, email, password: await unusablePassword(), isVerified: false, role: req.body.admin === true ? "admin" : "user" });
  if (workspace) await joinWorkspace({ workspaceId, userId: user._id, role, invitedBy: req.auth._id });
  const link = await createSignInLink(user);
  res.status(201).json({ person: person({ ...user.toObject(), signInToken: "set" }), link: link.url, emailed: await sendSignInLink(user, link, workspace?.name) });
};

const findPerson = async (id) => {
  const user = mongoose.isValidObjectId(id) ? await User.findById(id) : null;
  if (!user) throw new HttpError(404, "Person not found");
  return user;
};

const assertNotLastAdmin = async (user) => {
  if (user.role !== "admin" || user.deactivatedAt) return;
  const others = await User.countDocuments({ role: "admin", deactivatedAt: null, isVerified: true, _id: { $ne: user._id } });
  if (!others) throw new HttpError(400, "This is the only admin. Make someone else an admin first.");
};

/** PATCH /api/admin/people/:id { name?, admin?, active? } */
export const updatePerson = async (req, res) => {
  const user = await findPerson(req.params.id);
  const { name, admin, active } = req.body;
  if (admin === false || active === false) await assertNotLastAdmin(user);
  if (active === false && String(user._id) === String(req.auth._id)) throw new HttpError(400, "You can't deactivate your own account");

  if (typeof name === "string" && name.trim()) user.name = name.trim().slice(0, 100);
  if (typeof admin === "boolean") user.role = admin ? "admin" : "user";
  if (active === true) user.deactivatedAt = undefined;
  if (active === false) {
    user.deactivatedAt = new Date();
    user.sessionVersion += 1;
    user.signInToken = undefined;
  }
  await user.save();
  if (active === false) disconnect(user._id);
  res.json({ person: person(user) });
};

/** POST /api/admin/people/:id/link: a new one-time link, for someone who is locked out or never got theirs */
export const newLink = async (req, res) => {
  const user = await findPerson(req.params.id);
  if (user.deactivatedAt) throw new HttpError(400, "Reactivate this account first");
  const link = await createSignInLink(user);
  res.json({ link: link.url, emailed: await sendSignInLink(user, link) });
};

/** POST /api/admin/people/:id/sign-out: end every session this person has */
export const signOutEverywhere = async (req, res) => {
  const user = await findPerson(req.params.id);
  await User.updateOne({ _id: user._id }, { $inc: { sessionVersion: 1 } });
  disconnect(user._id);
  res.json({ success: true });
};

const describeService = (service, saved) => ({
  key: service.key,
  label: service.label,
  on: Boolean(service.isOn()),
  note: service.note?.(),
  canTest: Boolean(service.test),
  redirectUri: service.redirect ? redirectUri(service.redirect) : undefined,
  fields: service.fields.map(({ key, label, placeholder, secret }) => ({
    key,
    label,
    placeholder,
    secret,
    // Secrets never leave the server; the page only learns that one is set
    set: Boolean(process.env[key]),
    value: secret ? undefined : process.env[key] || "",
    locked: isSetInEnv(key),
    saved: saved.has(key),
  })),
});

const describeSettings = (instance) => ({
  publicUrl: publicUrl(),
  join: instance.join,
  joinDomain: instance.joinDomain,
  email: isEmailConfigured(),
  features: FEATURES.map(({ key, label, needs }) => ({ key, label, needs, on: !instance.disabledFeatures.includes(key) })),
  services: SERVICES.map((service) => describeService(service, instance.services)),
});

/** GET /api/admin/settings */
export const readSettings = async (req, res) => {
  res.json(describeSettings(await getInstance({ fresh: true })));
};

/** PATCH /api/admin/settings { join?, joinDomain?, disabledFeatures?, publicUrl? } */
export const updateSettings = async (req, res) => {
  const { join, joinDomain, disabledFeatures, publicUrl: url } = req.body;
  const change = {};
  if (join !== undefined) {
    if (!["invited", "domain", "anyone"].includes(join)) throw new HttpError(400, "Unknown choice");
    if (join === "domain") {
      const domain = String(joinDomain || "").trim().toLowerCase().replace(/^@/, "");
      if (!DOMAIN_RE.test(domain)) throw new HttpError(400, "Enter a domain such as example.com");
      if (!isEmailConfigured()) throw new HttpError(400, "Set up email first, so PlanCrest can check people own their address");
      change.joinDomain = domain;
    }
    change.join = join;
  }
  if (disabledFeatures !== undefined) change.disabledFeatures = cleanFeatureKeys(disabledFeatures);
  if (url !== undefined) {
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      throw new HttpError(400, "Enter a full address such as https://plan.example.com");
    }
    if (!["http:", "https:"].includes(parsed.protocol)) throw new HttpError(400, "The address must start with https://");
    change.publicUrl = parsed.origin;
  }
  res.json(describeSettings(await updateInstance({ $set: change })));
};

const findService = (key) => {
  const service = SERVICES.find((s) => s.key === key);
  if (!service) throw new HttpError(404, "Unknown service");
  return service;
};

/** PUT /api/admin/services/:key { values }: an empty value removes it, a missing one leaves it */
export const updateService = async (req, res) => {
  const service = findService(req.params.key);
  const $set = {};
  const $unset = {};
  for (const { key, label } of service.fields) {
    const value = req.body.values?.[key];
    if (value === undefined || isSetInEnv(key)) continue;
    if (typeof value !== "string" || value.length > MAX_SERVICE_VALUE) throw new HttpError(400, `${label} isn't valid`);
    if (value.trim()) $set[`services.${key}`] = encrypt(value.trim());
    else $unset[`services.${key}`] = 1;
  }
  res.json(describeSettings(await updateInstance({ $set, $unset })));
};

/** POST /api/admin/services/:key/test */
export const testService = async (req, res) => {
  const service = findService(req.params.key);
  if (!service.test) throw new HttpError(404, "Nothing to test");
  try {
    const user = await User.findById(req.auth._id).select("name email").lean();
    res.json({ ok: true, message: await service.test(user) });
  } catch (error) {
    // Admins need the service's own reason to fix their settings
    res.json({ ok: false, message: String(error.message || error).slice(0, 300) });
  }
};

/** GET /api/admin/system */
export const readSystem = async (req, res) => {
  const [people, workspaces, projects, tasks, files, database] = await Promise.all([
    User.countDocuments({ deactivatedAt: null }),
    Workspace.countDocuments({ status: "active" }),
    Project.countDocuments({ status: { $ne: "archived" } }),
    Task.countDocuments({ isArchived: { $ne: true } }),
    storageUsed(),
    mongoose.connection.db.stats().catch(() => null),
  ]);
  res.json({
    version,
    node: process.version,
    uptime: Math.round(process.uptime()),
    memory: process.memoryUsage.rss(),
    databaseBytes: database ? database.storageSize + database.indexSize : null,
    files,
    counts: { people, workspaces, projects, tasks },
    apiUrl: apiBaseUrl(),
  });
};

/** GET /api/admin/backup */
export const downloadBackup = async (req, res) => {
  const stamp = new Date().toISOString().slice(0, 10);
  res.set({ "Content-Type": "application/gzip", "Content-Disposition": `attachment; filename="plancrest-${stamp}.gz"`, "Cache-Control": "no-store" });
  try {
    await writeBackup(res);
  } catch (error) {
    console.error("Backup failed:", error.message);
    // Part of the file may be out already; cutting the connection is what tells the browser it failed
    res.destroy();
  }
};
