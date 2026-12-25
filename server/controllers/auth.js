import crypto from "crypto";
import User from "../models/user.js";
import WorkspaceInvitation from "../models/workspaceInvitation.js";
import { hashToken, isEmail, normalizeEmail, passwordProblem, sanitizeUser } from "../utils/accounts.js";
import { hashPassword, comparePassword } from "../utils/auth.js";
import { acceptFor } from "./invitations.js";
import { getInstance, needsSetup } from "../utils/instance.js";
import { isEmailConfigured, messageEmail, sendSimpleEmail } from "../utils/mailService.js";
import { clearAuthCookie, startSession } from "../utils/session.js";

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;

const generateCode = () => crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");

const sendVerificationEmail = (email, code) =>
  sendSimpleEmail({
    to: email,
    subject: "Verify your email - PlanCrest",
    html: messageEmail({ heading: "Verify your email", lines: ["Enter this code to finish creating your account. It works for 24 hours."], code }),
    text: `Your PlanCrest verification code is ${code}. It expires in 24 hours.`,
  });

/** Someone holding an invitation link was let in by whoever sent it. */
const findInvitation = (token, email) =>
  token ? WorkspaceInvitation.findOne({ token: String(token), email, status: "pending", expiresAt: { $gt: new Date() } }) : null;

/** Why this person can't create their own account here, or null. */
const joinProblem = (instance, email, invitation) => {
  if (invitation || instance.join === "anyone") return null;
  if (instance.join === "domain" && instance.joinDomain && email.endsWith(`@${instance.joinDomain}`)) return null;
  return instance.join === "domain"
    ? `Only people with an @${instance.joinDomain} address can create an account here`
    : "Accounts here are created by an admin. Ask them to add you.";
};

export const register = async (req, res) => {
  try {
    const name = String(req.body.name || "").trim().slice(0, 100);
    const email = normalizeEmail(req.body.email);
    const { password } = req.body;

    if (!name || !isEmail(email)) return res.status(400).json({ error: "Name, a valid email, and a password are required" });
    const problem = passwordProblem(password);
    if (problem) return res.status(400).json({ error: problem });
    if (await needsSetup()) return res.status(409).json({ error: "PlanCrest hasn't been set up yet", code: "SETUP_NEEDED" });

    const instance = await getInstance();
    const invitation = await findInvitation(req.body.invite, email);
    const refused = joinProblem(instance, email, invitation);
    if (refused) return res.status(403).json({ error: refused, code: "INVITE_ONLY" });

    const existingUser = await User.findOne({ email });
    if (existingUser && (existingUser.isVerified || existingUser.signInToken)) {
      return res.status(400).json({ error: "Email already exists" });
    }

    // Nothing to check the address with when email is off, so the join setting is the only gate
    const verified = Boolean(invitation) || !isEmailConfigured();
    if (verified && !invitation && instance.join === "domain") {
      return res.status(503).json({ error: "New accounts need email to be set up on this server first. Ask an admin to add you." });
    }

    const code = generateCode();
    const fields = {
      name,
      password: await hashPassword(password),
      isVerified: verified,
      emailUnchecked: verified && !invitation ? true : undefined,
      verificationCode: verified ? "" : hashToken(code),
      verificationCodeExpires: verified ? undefined : new Date(Date.now() + VERIFICATION_TTL_MS),
    };

    // An unverified account can be re-registered (e.g. the first email never arrived)
    const user = existingUser || new User({ email });
    user.set(fields);
    await user.save();

    if (invitation) await acceptFor(invitation.token, user._id);
    if (verified) {
      const token = startSession(req, res, user);
      return res.json({ ...sanitizeUser(user), token, signedIn: true });
    }

    const emailResult = await sendVerificationEmail(email, code);
    if (!emailResult.success) {
      return res.json({
        message: "Account created but the verification email could not be sent. Try resending it.",
        warning: "Email delivery failed",
      });
    }
    return res.json({ message: "Verification code sent to email" });
  } catch (error) {
    console.error("Error in register:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const resendVerification = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const user = await User.findOne({ email });

    if (user && !user.isVerified) {
      const code = generateCode();
      user.verificationCode = hashToken(code);
      user.verificationCodeExpires = new Date(Date.now() + VERIFICATION_TTL_MS);
      await user.save();
      await sendVerificationEmail(email, code);
    }

    // Same response either way so this can't be used to discover accounts
    res.json({ message: "If that account needs verification, a new code has been sent." });
  } catch (error) {
    console.error("Error resending verification:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const verifyEmail = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const { code } = req.body;
    if (!email || !code) {
      return res.status(400).json({ error: "Email and code are required" });
    }

    const user = await User.findOne({
      email,
      verificationCode: hashToken(code),
      verificationCodeExpires: { $gt: new Date() },
    });
    if (!user) return res.status(400).json({ error: "Invalid or expired code" });

    user.isVerified = true;
    user.verificationCode = "";
    user.verificationCodeExpires = undefined;
    await user.save();

    return res.json({ message: "Email verified successfully!" });
  } catch (error) {
    console.error("Error verifying email:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const login = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const { password } = req.body;

    if (!email || typeof password !== "string" || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    const user = await User.findOne({ email }).exec();
    const match = user ? await comparePassword(password, user.password) : false;
    if (!user || !match) {
      return res.status(400).json({ error: "Invalid email or password" });
    }

    if (!user.isVerified) {
      return res.status(400).json({ error: "Email not verified" });
    }

    if (user.deactivatedAt) {
      return res.status(403).json({ error: "This account has been deactivated. Ask an admin to turn it back on." });
    }

    await User.updateOne({ _id: user._id }, { lastActive: new Date() });
    res.json({ ...sanitizeUser(user), token: startSession(req, res, user) });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
};

export const logout = async (req, res) => {
  clearAuthCookie(req, res);
  res.set("Cache-Control", "no-store");
  return res.json({ success: true, message: "Signout success" });
};

export const currentUser = async (req, res) => {
  try {
    const user = await User.findById(req.auth._id).exec();
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }
    return res.json(sanitizeUser(user));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error" });
  }
};

export const forgotPassword = async (req, res) => {
  try {
    if (!isEmailConfigured()) {
      return res.status(503).json({ error: "This server can't send email. Ask an admin for a new sign-in link.", code: "EMAIL_OFF" });
    }
    const email = normalizeEmail(req.body.email);
    const user = await User.findOne({ email });

    if (user) {
      const code = generateCode();
      user.passwordResetCode = hashToken(code);
      user.passwordResetCodeExpires = new Date(Date.now() + RESET_TTL_MS);
      await user.save();

      const emailResult = await sendSimpleEmail({
        to: email,
        subject: "Reset your password - PlanCrest",
        html: messageEmail({ heading: "Reset your password", lines: ["Enter this code to choose a new password. It works for 1 hour. If you didn't ask for it, ignore this email."], code }),
        text: `Your PlanCrest password reset code is ${code}. It expires in 1 hour.`,
      });
      if (!emailResult.success) {
        console.error("Failed to send password reset email:", emailResult.error);
      }
    }

    // Same response whether or not the account exists
    return res.json({
      ok: true,
      message: "If an account exists for that email, a reset code has been sent. Check your spam folder too.",
    });
  } catch (error) {
    console.error("Error in forgotPassword:", error);
    res.status(500).json({ error: "Error sending email" });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const { code, newPassword } = req.body;

    if (!email || !code || typeof newPassword !== "string") {
      return res.status(400).json({ error: "All fields are required." });
    }
    const problem = passwordProblem(newPassword);
    if (problem) return res.status(400).json({ error: problem });

    const user = await User.findOne({
      email,
      passwordResetCode: hashToken(code),
      passwordResetCodeExpires: { $gt: new Date() },
    });
    if (!user) {
      return res.status(400).json({ error: "Invalid or expired code." });
    }

    user.password = await hashPassword(newPassword);
    user.passwordResetCode = "";
    user.passwordResetCodeExpires = undefined;
    // Completing a reset proves ownership of the inbox
    user.isVerified = true;
    user.sessionVersion += 1;
    await user.save();

    res.json({ ok: true, message: "Password reset successful." });
  } catch (err) {
    console.error("Error resetting password:", err);
    res.status(500).json({ error: "Error! Try again." });
  }
};

export const updateProfile = async (req, res) => {
  try {
    const { name, gender } = req.body;
    const userId = req.auth._id;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: "Name is required." });
    }

    const updateData = { name: String(name).trim() };
    if (gender && ["male", "female", "other", "not specified"].includes(gender)) {
      updateData.gender = gender;
    }

    const updatedUser = await User.findByIdAndUpdate(userId, updateData, {
      returnDocument: "after",
      runValidators: true,
    });

    if (!updatedUser) {
      return res.status(404).json({ error: "User not found" });
    }

    res.json({
      message: "Profile updated successfully",
      user: sanitizeUser(updatedUser),
    });
  } catch (error) {
    console.error("Error updating profile:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const userId = req.auth._id;

    if (!currentPassword || typeof newPassword !== "string") {
      return res
        .status(400)
        .json({ error: "Both current and new passwords are required." });
    }

    const problem = passwordProblem(newPassword);
    if (problem) return res.status(400).json({ error: problem });

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    const match = await comparePassword(currentPassword, user.password);
    if (!match) {
      return res.status(400).json({ error: "Current password is incorrect." });
    }

    user.password = await hashPassword(newPassword);
    user.sessionVersion += 1;
    await user.save();
    // Every other session is now signed out; keep this one
    startSession(req, res, user);

    res.json({ message: "Password changed successfully" });
  } catch (error) {
    console.error("Error changing password:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
