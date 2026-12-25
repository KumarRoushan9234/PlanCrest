import "./config/env.js";
import "./models/index.js"; // register every model so populate() works from any route
import express from "express";
import compression from "compression";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import { existsSync, readdirSync } from "fs";
import { fileURLToPath, pathToFileURL } from "url";
import path from "path";
import { isProduction } from "./config/env.js";
import { announceProjectChanges } from "./utils/live.js";
import { corsOptions, verifyFeature, verifyOrigin, apiLimiter } from "./middlewares/security.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();

// Behind a reverse proxy (Render, Railway, Nginx) so rate limiting sees real IPs
app.set("trust proxy", 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    // Google's sign-in popup has to be able to talk back to the page that opened it
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    // Only meaningful over HTTPS, and some people run PlanCrest on a home network without it
    strictTransportSecurity: process.env.NODE_ENV === "production" ? { maxAge: 15552000, includeSubDomains: false } : false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "https://apis.google.com"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "blob:", "https:"],
        mediaSrc: ["'self'", "blob:", "https:"],
        connectSrc: ["'self'", "https://*.googleapis.com"],
        frameSrc: ["'self'", "https://*.firebaseapp.com", "https://res.cloudinary.com"],
        objectSrc: ["'none'"],
        upgradeInsecureRequests: null,
      },
    },
  })
);
app.use(
  compression({
    // Chat events must arrive one by one, not when a buffer fills
    filter: (req, res) => !String(res.getHeader("Content-Type")).startsWith("text/event-stream") && compression.filter(req, res),
  })
);
app.use(cors(corsOptions));
app.use(
  express.json({
    limit: "2mb",
    // Keep the raw payload so webhook signatures can be verified
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(cookieParser());
if (!process.env.NODE_TEST_CONTEXT) {
  // The end of these addresses lets whoever has it in, so it never reaches a log
  morgan.token("url", (req) => (req.originalUrl || req.url).replace(/(\/(?:welcome|invite|invitations\/details|invitations\/accept|invitations)\/)[^/?]+/, "$1…"));
  app.use(morgan(isProduction ? ":date[iso] :method :url :status :response-time ms" : "dev", { skip: (req) => req.path === "/api/health" }));
}
// Hosts poll this to know the app is up, so it needs neither the database nor a limit
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", uptime: process.uptime() });
});

app.use("/api", apiLimiter, verifyOrigin, verifyFeature, announceProjectChanges);

// Route files mount under /api, except those with their own prefix
const ROUTE_PREFIXES = {
  "chat.js": "/api/chat",
  "uploads.js": "/api/uploads",
  "ai.js": "/api/ai",
};

const routesDir = path.join(__dirname, "routes");
for (const routeFile of readdirSync(routesDir).filter((f) => f.endsWith(".js"))) {
  const route = await import(pathToFileURL(path.join(routesDir, routeFile)).href);
  app.use(ROUTE_PREFIXES[routeFile] || "/api", route.default);
}

app.use("/api", (req, res) => {
  res.status(404).json({ error: "Not found" });
});

// The built web app, when it is here: one address for everything
const webDir = [process.env.WEB_DIR, path.join(__dirname, "public"), path.join(__dirname, "../client/dist")].find((dir) => dir && existsSync(path.join(dir, "index.html")));
if (webDir) {
  // Built files have a hash in their name, so a changed file is a new file
  app.use("/assets", express.static(path.join(webDir, "assets"), { immutable: true, maxAge: "1y", fallthrough: false }));
  app.use(express.static(webDir, { index: false, maxAge: "1h" }));
  app.get("/{*path}", (req, res) => {
    res.set("Cache-Control", "no-cache");
    res.sendFile(path.join(webDir, "index.html"));
  });
}

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.name === "UnauthorizedError") {
    return res
      .status(401)
      .json({ error: "No authorization token was found", code: "UNAUTHORIZED" });
  }
  if (err.name === "CastError") {
    return res.status(400).json({ error: "Invalid ID" });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON body" });
  }
  if (!err.status || err.status >= 500) console.error(err);
  res.status(err.status || 500).json({
    error: isProduction && !(err.status < 500) ? "Internal server error" : err.message,
  });
});

export default app;
