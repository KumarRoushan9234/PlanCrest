import crypto from "node:crypto";
import User from "../models/user.js";
import { publicUrl } from "../config/env.js";
import { hashPassword } from "./auth.js";
import { isEmailConfigured, messageEmail, sendSimpleEmail } from "./mailService.js";

export const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 72; // bcrypt ignores anything longer
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LINK_DAYS = 7;

export const hashToken = (token) => crypto.createHash("sha256").update(String(token).trim()).digest("hex");
export const normalizeEmail = (email) => String(email || "").trim().toLowerCase();
export const isEmail = (email) => EMAIL_RE.test(email) && email.length <= 200;

/** Why a password can't be used, or null. */
export const passwordProblem = (password) => {
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  if (Buffer.byteLength(password) > MAX_PASSWORD_LENGTH) return `Password can be at most ${MAX_PASSWORD_LENGTH} characters`;
  return null;
};

/** For accounts whose owner hasn't chosen a password: nothing anyone can type matches it. */
export const unusablePassword = () => hashPassword(crypto.randomBytes(32).toString("hex"));

/**
 * A one-time link with which someone chooses a password and gets in. It works
 * as a welcome for new accounts and as a reset for existing ones.
 */
export const createSignInLink = async (user) => {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + LINK_DAYS * 24 * 60 * 60 * 1000);
  await User.updateOne({ _id: user._id }, { signInToken: hashToken(token), signInTokenExpires: expiresAt });
  return { url: `${publicUrl()}/welcome/${token}`, expiresAt };
};

/** Email the link when email works. The admin gets it to pass on either way. */
export const sendSignInLink = async (user, link, teamName) => {
  if (!isEmailConfigured()) return false;
  const { success } = await sendSimpleEmail({
    to: user.email,
    subject: `Your ${teamName || "PlanCrest"} account`,
    html: messageEmail({ heading: `Hello ${user.name}`, lines: ["Choose a password to sign in. This link works once, for 7 days."], button: { label: "Choose a password", url: link.url } }),
    text: `Choose a password to sign in: ${link.url}\nThis link works once, for 7 days.`,
  });
  return success;
};

/** What the browser may know about an account. */
export const sanitizeUser = (user) => {
  const data = user.toObject ? user.toObject() : { ...user };
  for (const key of ["password", "verificationCode", "verificationCodeExpires", "passwordResetCode", "passwordResetCodeExpires", "signInToken", "signInTokenExpires", "sessionVersion"]) delete data[key];
  return data;
};
