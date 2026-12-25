import crypto from "node:crypto";
import mongoose from "mongoose";
import Instance from "../models/instance.js";
import User from "../models/user.js";
import { publicUrl } from "../config/env.js";
import { isFirebaseEnabled } from "../config/firebaseAdmin.js";
import { hashToken, isEmail, normalizeEmail, passwordProblem, sanitizeUser } from "../utils/accounts.js";
import { hashPassword } from "../utils/auth.js";
import { safeEqual } from "../utils/crypto.js";
import { DEMO_PEOPLE, isDemo } from "../utils/demo.js";
import { FEATURES, PRESETS, cleanFeatureKeys, enabledFeatures } from "../utils/features.js";
import { getInstance, needsSetup, updateInstance } from "../utils/instance.js";
import { SERVICES } from "../utils/services.js";
import { isEmailConfigured } from "../utils/mailService.js";
import { startSession } from "../utils/session.js";
import { createWorkspaceFor } from "../utils/workspaceFactory.js";

/**
 * Whoever finishes setup owns the installation, so it takes a code only the
 * person running the server can see. Derived from the secret: the same after a
 * restart and on every process, with nothing to store.
 */
export const setupCode = () =>
  process.env.SETUP_CODE || crypto.createHmac("sha256", process.env.JWT_SECRET).update("plancrest-setup").digest("hex").slice(0, 10).toUpperCase();

/** GET /api/auth/config: what the web app needs to know before anyone signs in */
export const authConfig = async (req, res) => {
  const instance = await getInstance();
  const { FIREBASE_API_KEY: apiKey, FIREBASE_AUTH_DOMAIN: authDomain, FIREBASE_PROJECT_ID: projectId, FIREBASE_APP_ID: appId } = process.env;
  res.json({
    setupNeeded: !instance.setupAt,
    features: enabledFeatures(instance.disabledFeatures),
    email: isEmailConfigured(),
    ai: SERVICES.find((service) => service.key === "ai").isOn(),
    join: instance.join,
    joinDomain: instance.join === "domain" ? instance.joinDomain : undefined,
    googleSignIn: isFirebaseEnabled(),
    // Public by design: Firebase's web settings identify the project, they don't grant access
    google: isFirebaseEnabled() && apiKey && authDomain ? { apiKey, authDomain, projectId, appId } : undefined,
    demo: isDemo() ? DEMO_PEOPLE.map(({ key, name, title }) => ({ key, name, title })) : undefined,
    ...(instance.setupAt ? {} : { choices: { features: FEATURES.map(({ key, label, needs }) => ({ key, label, needs })), presets: PRESETS } }),
  });
};

/** POST /api/setup: create the owner, their first workspace, and the installation's settings */
export const completeSetup = async (req, res) => {
  if (!(await needsSetup())) return res.status(409).json({ error: "PlanCrest is already set up. Sign in instead." });

  const { code, password, presetOff } = req.body;
  const name = String(req.body.name || "").trim().slice(0, 100);
  const teamName = String(req.body.teamName || "").trim().slice(0, 100);
  const email = normalizeEmail(req.body.email);

  if (!safeEqual(String(code || "").trim().toUpperCase(), setupCode().toUpperCase())) {
    return res.status(403).json({ error: "That setup code isn't right. It is in the server's log.", field: "code" });
  }
  if (!name || !isEmail(email) || !teamName) return res.status(400).json({ error: "Your name, a valid email and a team name are required" });
  const problem = passwordProblem(password);
  if (problem) return res.status(400).json({ error: problem, field: "password" });

  // Claim it first: of two people finishing at the same moment, only one succeeds
  const hashed = await hashPassword(password);
  try {
    await Instance.updateOne({ _id: "instance", setupAt: null }, { setupAt: new Date() }, { upsert: true, setDefaultsOnInsert: true });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: "PlanCrest is already set up. Sign in instead." });
    throw error;
  }

  const userId = new mongoose.Types.ObjectId();
  try {
    const user = await User.create({ _id: userId, name, email, password: hashed, isVerified: true, role: "admin", lastActive: new Date() });
    await createWorkspaceFor(user._id, { name: teamName });
    const features = Array.isArray(req.body.features) ? cleanFeatureKeys(req.body.features) : null;
    await updateInstance({
      publicUrl: req.headers.origin || `${req.protocol}://${req.host}`,
      disabledFeatures: features ? FEATURES.map((f) => f.key).filter((key) => !features.includes(key)) : cleanFeatureKeys(presetOff),
    });
    console.log(`PlanCrest is set up at ${publicUrl()}`);
    return res.status(201).json({ ...sanitizeUser(user), token: startSession(req, res, user) });
  } catch (error) {
    // Leave it as it was, so setup can be tried again
    await User.deleteOne({ _id: userId });
    await Instance.updateOne({ _id: "instance" }, { $unset: { setupAt: 1 } });
    await getInstance({ fresh: true });
    throw error;
  }
};

/** POST /api/demo/sign-in { person }: only on a demo, and only as one of its made-up people */
export const demoSignIn = async (req, res) => {
  const person = isDemo() && DEMO_PEOPLE.find((p) => p.key === req.body.person);
  const user = person && (await User.findOne({ email: person.email, deactivatedAt: null }));
  if (!user) return res.status(404).json({ error: "Not found" });
  return res.json({ ...sanitizeUser(user), token: startSession(req, res, user) });
};

const byToken = (token) => User.findOne({ signInToken: hashToken(token), signInTokenExpires: { $gt: new Date() }, deactivatedAt: null });
const LINK_GONE = "This link has been used or has expired. Ask an admin for a new one.";

/** GET /api/welcome/:token: whose link this is */
export const readSignInLink = async (req, res) => {
  const user = await byToken(req.params.token);
  if (!user) return res.status(404).json({ error: LINK_GONE });
  return res.json({ name: user.name, email: user.email });
};

/** POST /api/welcome/:token: choose a password and get in. The link stops working. */
export const useSignInLink = async (req, res) => {
  const problem = passwordProblem(req.body.password);
  if (problem) return res.status(400).json({ error: problem });
  const password = await hashPassword(req.body.password);
  const user = await User.findOneAndUpdate(
    { signInToken: hashToken(req.params.token), signInTokenExpires: { $gt: new Date() }, deactivatedAt: null },
    { $set: { password, isVerified: true, lastActive: new Date() }, $unset: { signInToken: 1, signInTokenExpires: 1, emailUnchecked: 1 }, $inc: { sessionVersion: 1 } },
    { returnDocument: "after" }
  );
  if (!user) return res.status(404).json({ error: LINK_GONE });
  return res.json({ ...sanitizeUser(user), token: startSession(req, res, user) });
};
