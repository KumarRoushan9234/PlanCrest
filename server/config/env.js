import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

dotenv.config({ quiet: true });

const serverDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Optional second place for settings: server/config.local.json (git-ignored).
 * Same names as the environment variables. Real environment variables and
 * .env always win, so the file only fills in what is missing.
 */
const configFile = path.join(serverDir, "config.local.json");
if (fs.existsSync(configFile) && !process.env.PLANCREST_DEMO) {
  try {
    const values = JSON.parse(fs.readFileSync(configFile, "utf8"));
    for (const [key, value] of Object.entries(values)) {
      if (key.startsWith("_") || value === "" || value == null) continue;
      if (process.env[key] === undefined || process.env[key] === "") process.env[key] = String(value);
    }
  } catch (error) {
    console.error(`config.local.json could not be read: ${error.message}`);
    process.exit(1);
  }
}

export const isProduction = process.env.NODE_ENV === "production";

/** Everything PlanCrest keeps outside the database: generated secrets and uploaded files. */
export const dataDir = path.resolve(process.env.DATA_DIR || path.join(serverDir, "data"));

// Railway and most hosts name their database variable MONGO_URL
process.env.DATABASE ||= process.env.MONGO_URL || "mongodb://127.0.0.1:27017/plancrest";

/**
 * Without a JWT_SECRET, make one on the first start and keep it, so nobody has
 * to invent a secret to install PlanCrest. A JWT_SECRET that is set always wins,
 * and then nothing is generated: connected accounts are encrypted with it.
 */
export const secretsFile = path.join(dataDir, "secrets.json");
if (!process.env.JWT_SECRET) {
  try {
    if (!fs.existsSync(secretsFile)) {
      fs.mkdirSync(dataDir, { recursive: true });
      const secret = () => crypto.randomBytes(48).toString("base64url");
      // wx: if two processes start at once, only one writes and both read the same file
      try {
        fs.writeFileSync(secretsFile, JSON.stringify({ JWT_SECRET: secret(), ENCRYPTION_KEY: secret() }, null, 2), { flag: "wx", mode: 0o600 });
      } catch (error) {
        if (error.code !== "EEXIST") throw error;
      }
    }
    const saved = JSON.parse(fs.readFileSync(secretsFile, "utf8"));
    process.env.JWT_SECRET = saved.JWT_SECRET;
    process.env.ENCRYPTION_KEY ||= saved.ENCRYPTION_KEY;
  } catch (error) {
    console.error(`PlanCrest couldn't save its secrets in ${dataDir}: ${error.message}\nMake that folder writable, or set JWT_SECRET to a long random value.`);
    process.exit(1);
  }
}

if (process.env.JWT_SECRET.length < 32) {
  console.warn("JWT_SECRET is shorter than 32 characters. Use a long random value in production.");
}

const trimUrl = (url) => url.trim().replace(/\/$/, "");
const hostUrl = process.env.RAILWAY_PUBLIC_DOMAIN || process.env.VERCEL_PROJECT_PRODUCTION_URL;

/**
 * Web addresses allowed to call the API besides its own. Only needed when the
 * web app is hosted somewhere else. CLIENT_URL may be a comma-separated list.
 */
export const allowedOrigins = (process.env.CLIENT_URL || (hostUrl ? `https://${hostUrl}` : ""))
  .split(",")
  .map(trimUrl)
  .filter(Boolean);

let savedUrl = "";
/** Remember the address people use, learned at setup or typed in on the Admin page. */
export const setPublicUrl = (url) => {
  savedUrl = trimUrl(url || "");
};

/** Where the web app lives. Links in emails, invitations and chat start with it. */
export const publicUrl = () => trimUrl(process.env.APP_URL || allowedOrigins[0] || savedUrl || `http://localhost:${process.env.PORT || 8000}`);
