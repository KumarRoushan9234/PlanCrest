import jwt from "jsonwebtoken";

const SESSION_DAYS = 7;

/**
 * The web app normally comes from this same server, so a Lax cookie is enough.
 * When it is hosted on another site the browser only sends the cookie back
 * with SameSite=None, which needs HTTPS.
 */
const cookieOptions = (req) => {
  const base = { httpOnly: true, path: "/", secure: req.secure };
  let fromElsewhere = false;
  try {
    fromElsewhere = Boolean(req.headers.origin) && new URL(req.headers.origin).hostname !== req.hostname;
  } catch {
    // An unreadable Origin is treated as this site; verifyOrigin already refused it if it changes anything
  }
  return { ...base, sameSite: fromElsewhere && req.secure ? "none" : "lax" };
};

export const signSessionToken = (user) =>
  jwt.sign({ _id: user._id, v: user.sessionVersion || 0 }, process.env.JWT_SECRET, {
    expiresIn: `${SESSION_DAYS}d`,
  });

/** Who a request says it's from, if the signature holds. For rate limiting; requireSignin does the real check. */
export const readSessionUserId = (req) => {
  const token = req.headers.authorization?.replace(/^Bearer /, "") || req.cookies?.token;
  if (!token) return null;
  try {
    return jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] })._id;
  } catch {
    return null;
  }
};

/** Start a session: sets the cookie and returns the token for clients that can't use cookies. */
export const startSession = (req, res, user) => {
  const token = signSessionToken(user);
  res.cookie("token", token, { ...cookieOptions(req), maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000 });
  return token;
};

export const clearAuthCookie = (req, res) => {
  res.clearCookie("token", cookieOptions(req));
};
