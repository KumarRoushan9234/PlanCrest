import Instance from "../models/instance.js";
import User from "../models/user.js";
import Workspace from "../models/workspace.js";
import { setPublicUrl } from "../config/env.js";
import { decrypt } from "./crypto.js";
import { enabledFeatures } from "./features.js";
import { SERVICE_KEYS } from "./services.js";

const FRESH_MS = 15_000;

// Set by the person hosting PlanCrest, so the Admin page can't override them
const fromEnv = new Set(SERVICE_KEYS.filter((key) => process.env[key]));
export const isSetInEnv = (key) => fromEnv.has(key);

let cached = null;
let loadedAt = 0;

const apply = (instance) => {
  setPublicUrl(instance.publicUrl);
  // The rest of the server reads service keys from process.env, wherever they were set
  for (const key of SERVICE_KEYS) {
    if (fromEnv.has(key)) continue;
    const value = decrypt(instance.services?.get(key));
    if (value) process.env[key] = value;
    else delete process.env[key];
  }
  cached = instance;
  loadedAt = Date.now();
  return instance;
};

/** People were already using this installation before it had settings: keep it working as it did. */
const adopt = async () => {
  const oldest = await Workspace.findOne().sort({ createdAt: 1 }).select("owner").lean();
  const owner = oldest?.owner || (await User.findOne().sort({ createdAt: 1 }).select("_id").lean())?._id;
  if (!owner) return null;
  if (!(await User.exists({ role: "admin" }))) await User.updateOne({ _id: owner }, { role: "admin" });
  return Instance.findByIdAndUpdate("instance", { $setOnInsert: { setupAt: new Date(), join: "anyone" } }, { upsert: true, returnDocument: "after", setDefaultsOnInsert: true });
};

/** This installation's settings, re-read every few seconds so several servers stay in step. */
export const getInstance = async ({ fresh = false } = {}) => {
  if (cached?.setupAt && !fresh && Date.now() - loadedAt < FRESH_MS) return cached;
  const saved = (await Instance.findById("instance")) || (await adopt()) || new Instance();
  return apply(saved);
};

/** Change settings and use them at once. */
export const updateInstance = async (change) => {
  const saved = await Instance.findByIdAndUpdate("instance", change, { upsert: true, returnDocument: "after", setDefaultsOnInsert: true, runValidators: true });
  return apply(saved);
};

/** Set up means somebody owns it. */
export const needsSetup = async () => !(await getInstance()).setupAt;

export const isFeatureOn = (key, workspace) => enabledFeatures(cached?.disabledFeatures, workspace?.settings?.disabledFeatures).includes(key);
