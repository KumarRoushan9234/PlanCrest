import User from "../models/user.js";
import WorkspaceInvitation from "../models/workspaceInvitation.js";
import { getFirebaseAuth, isFirebaseEnabled } from "../config/firebaseAdmin.js";
import { sanitizeUser, unusablePassword } from "../utils/accounts.js";
import { getInstance, needsSetup } from "../utils/instance.js";
import { startSession } from "../utils/session.js";

/** Find or create the account for a Google identity whose email Google has verified. */
export const linkGoogleAccount = async ({ uid, email, name, picture }) => {
  const user = await User.findOne({ email });
  if (!user) {
    return User.create({
      name: name || email.split("@")[0],
      email,
      // Google users sign in without a password; store an unusable random one
      password: await unusablePassword(),
      avatar: { url: picture },
      isVerified: true,
      isFirebaseUser: true,
      firebaseUid: uid,
    });
  }
  if (user.firebaseUid) return user;

  if (!user.isVerified || user.emailUnchecked) {
    // Whoever registered never proved they own this inbox, so their password and
    // any session must not carry over to the real owner.
    user.password = await unusablePassword();
    user.sessionVersion += 1;
    if (name) user.name = name;
  }
  user.firebaseUid = uid;
  user.isFirebaseUser = true;
  user.isVerified = true;
  user.emailUnchecked = undefined;
  if (picture && !user.avatar?.url) user.avatar = { url: picture };
  return user.save();
};

/**
 * Exchange a Firebase ID token (from Google sign-in on the client) for a
 * PlanCrest session. Identity comes only from the verified token, never from
 * client-supplied fields.
 */
export const firebaseAuth = async (req, res) => {
  try {
    if (!isFirebaseEnabled()) {
      return res.status(501).json({ error: "Google sign-in is not configured" });
    }

    const { idToken } = req.body;
    if (!idToken) {
      return res.status(400).json({ error: "idToken is required" });
    }

    let decoded;
    try {
      decoded = await getFirebaseAuth().verifyIdToken(idToken);
    } catch {
      return res.status(401).json({ error: "Invalid or expired Google sign-in token" });
    }

    const { uid, email, email_verified: emailVerified, name, picture } = decoded;
    if (!email || !emailVerified) {
      return res.status(400).json({ error: "Your Google account email is not verified" });
    }

    const address = email.toLowerCase();
    if (!(await User.exists({ email: address }))) {
      if (await needsSetup()) return res.status(409).json({ error: "PlanCrest hasn't been set up yet", code: "SETUP_NEEDED" });
      const { join, joinDomain } = await getInstance();
      const invited = await WorkspaceInvitation.exists({ email: address, status: "pending", expiresAt: { $gt: new Date() } });
      if (!invited && join !== "anyone" && !(join === "domain" && joinDomain && address.endsWith(`@${joinDomain}`))) {
        return res.status(403).json({ error: "Accounts here are created by an admin. Ask them to add you.", code: "INVITE_ONLY" });
      }
    }

    const user = await linkGoogleAccount({ uid, email: address, name, picture });
    if (user.firebaseUid !== uid) {
      return res.status(409).json({ error: "This email is linked to a different Google account" });
    }

    if (user.deactivatedAt) {
      return res.status(403).json({ error: "This account has been deactivated. Ask an admin to turn it back on." });
    }

    await User.updateOne({ _id: user._id }, { lastActive: new Date() });
    res.json({ ...sanitizeUser(user), token: startSession(req, res, user) });
  } catch (error) {
    console.error("Error in Firebase auth:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
