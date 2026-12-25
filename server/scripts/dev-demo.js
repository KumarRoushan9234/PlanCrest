/**
 * Zero-setup development: runs the API against a throwaway in-memory MongoDB
 * seeded with demo data. Nothing is written to any real database.
 *
 *   npm run dev:demo
 */
import fs from "fs";
import os from "os";
import path from "path";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

// Reuse a mongod binary that is already downloaded, if one is around.
const cacheDirs = [
  path.join(process.cwd(), "node_modules", ".cache", "mongodb-memory-server"),
  path.join(process.cwd(), "tests", "node_modules", ".cache", "mongodb-memory-server"),
  path.join(os.homedir(), ".cache", "mongodb-binaries"),
];
for (const dir of cacheDirs) {
  if (process.env.MONGOMS_SYSTEM_BINARY || !fs.existsSync(dir)) continue;
  const bin = fs.readdirSync(dir).find((f) => /^mongod(-[\w.-]+)?(\.exe)?$/.test(f));
  if (bin) process.env.MONGOMS_SYSTEM_BINARY = path.join(dir, bin);
}

const mongod = await MongoMemoryServer.create();
process.env.DATABASE = mongod.getUri("plancrest-demo");
process.env.JWT_SECRET ||= "demo-secret-demo-secret-demo-secret-1234";
process.env.NODE_ENV = "development";
process.env.PLANCREST_DEMO ||= "open";
// A demo never uses the developer's own services: nothing from the settings files
// gets through. What you put on the command line (an AI key, say) still works.
const own = ["../.env", "../config.local.json"].map((name) => new URL(name, import.meta.url)).filter((url) => fs.existsSync(url));
for (const url of own) {
  const text = fs.readFileSync(url, "utf8");
  const names = url.pathname.endsWith(".json") ? Object.keys(JSON.parse(text)) : Object.keys(dotenv.parse(text));
  for (const name of names) process.env[name] ??= "";
}

await mongoose.connect(process.env.DATABASE);
const { seedDemo } = await import("./seed-demo.js");
await seedDemo();
await mongoose.disconnect();

const stop = async () => {
  await mongod.stop();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

await import("../server.js");
