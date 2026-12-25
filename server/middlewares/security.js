import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { readSessionUserId } from "../utils/session.js";
import { featuresForPath } from "../utils/features.js";
import { getInstance, isFeatureOn } from "../utils/instance.js";
import { allowedOrigins, isProduction } from "../config/env.js";

const isLocalhost = (origin) =>
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

/** The page came from this same server. Browsers set both headers, so a foreign site can't fake this. */
const isSameOrigin = (req, origin) => {
  try {
    return new URL(origin).host === req.host;
  } catch {
    return false;
  }
};

const isAllowedOrigin = (req, origin) =>
  isSameOrigin(req, origin) || allowedOrigins.includes(origin) || (!isProduction && isLocalhost(origin));

export const corsOptions = (req, callback) => {
  const { origin } = req.headers;
  callback(null, {
    // Non-browser clients (curl, server-to-server, OAuth redirects) send no Origin
    origin: Boolean(origin) && isAllowedOrigin(req, origin) ? origin : false,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "X-Tab"],
  });
};

/**
 * CSRF defence: reject state-changing requests that a browser sent from an
 * origin we don't trust. Browsers always attach Origin to cross-site
 * POST/PUT/PATCH/DELETE requests, so this blocks forged cookie-authenticated
 * requests without needing a token round-trip.
 */
export const verifyOrigin = (req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const { origin } = req.headers;
  if (!origin || isAllowedOrigin(req, origin)) return next();
  return res.status(403).json({ error: "This address isn't allowed to use the API. Set CLIENT_URL to it if it should be." });
};

/** Refuse requests to a part of PlanCrest that an admin has switched off. */
export const verifyFeature = async (req, res, next) => {
  try {
    await getInstance();
    req.features = featuresForPath(req.path);
    if (req.features.every((key) => isFeatureOn(key))) return next();
    return res.status(404).json({ error: "This feature is turned off", code: "FEATURE_OFF" });
  } catch (error) {
    return next(error);
  }
};

const limiter = (windowMinutes, limit, message, options) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: message },
    ...options,
  });

/** Brute-force protection for login, code verification, and password reset. */
export const authLimiter = limiter(
  15,
  20,
  "Too many attempts. Please wait a few minutes and try again.",
  // Only failures count: a whole office signs in from one address
  { skipSuccessfulRequests: true }
);

/** Limits outgoing email triggered by unauthenticated users. */
export const emailLimiter = limiter(
  60,
  10,
  "Too many email requests. Please try again later."
);

/** General API ceiling: per person when signed in (an office shares one IP), otherwise per IP. */
export const apiLimiter = limiter(15, 1000, "Too many requests. Please slow down.", {
  keyGenerator: (req) => readSessionUserId(req) ?? ipKeyGenerator(req.ip),
});
