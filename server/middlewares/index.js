import { expressjwt } from "express-jwt";
import User from "../models/user.js";

// Endpoints reachable without a session. Several routers apply requireAuth
// with router.use() while mounted at /api, so every public path must be
// listed here or it would be rejected by those routers.
const PUBLIC_PATHS = [
  "/api/health",
  "/api/login",
  "/api/register",
  "/api/logout",
  "/api/forgot-password",
  "/api/reset-password",
  "/api/verify-email",
  "/api/resend-verification",
  "/api/firebase-auth",
  "/api/auth/config",
  "/api/setup",
  "/api/demo/sign-in",
  /^\/api\/welcome\/[^/]+$/,
  /^\/api\/invitations\/details\/[^/]+$/,
  // OAuth redirects and signed webhooks authenticate themselves (state token / HMAC)
  /^\/api\/integrations\/[\w-]+\/callback$/,
  "/api/integrations/github/webhook",
];

/**
 * Changing a password raises the user's session version, which ends every
 * session issued before it; deactivating an account ends them all. Several
 * routers check sign-in on the same request, so the lookup runs once.
 */
const isRevoked = async (req, token) => {
  if (req.account) return false;
  const user = await User.findById(token.payload._id).select("sessionVersion role deactivatedAt").lean();
  if (!user || user.deactivatedAt || (user.sessionVersion || 0) !== (token.payload.v || 0)) return true;
  req.account = user;
  return false;
};

export const requireSignin = expressjwt({
  getToken: (req) => {
    if (req.headers.authorization?.startsWith("Bearer ")) {
      return req.headers.authorization.slice(7);
    }
    if (req.cookies?.token) {
      return req.cookies.token;
    }
    return null;
  },
  secret: process.env.JWT_SECRET,
  algorithms: ["HS256"],
  isRevoked,
}).unless({ path: PUBLIC_PATHS });

// Custom error handler for auth middleware
export const handleAuthError = (err, req, res, next) => {
  if (err.name === "UnauthorizedError") {
    return res.status(401).json({
      error: "No authorization token was found",
      code: "UNAUTHORIZED",
    });
  }
  next(err);
};

// Export alias for consistency with new routes
export const requireAuth = requireSignin;

/** People who manage this installation. It gives no access to workspaces they aren't in. */
export const requireInstanceAdmin = (req, res, next) =>
  req.account?.role === "admin" ? next() : res.status(403).json({ error: "Only an admin of this server can do that" });

// Re-export permission middlewares for convenience
export {
  requireWorkspaceMember as requireWorkspaceAccess,
  requireProjectAccess,
  requireWorkspaceAdmin,
  requireProjectAdmin,
  canCreateTask,
  canEditTask,
  requireWorkspaceOwnerOrAdmin,
} from "./permissions.js";
