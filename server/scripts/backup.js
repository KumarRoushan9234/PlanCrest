// npm run backup [file]
import fs from "node:fs";
import path from "node:path";
import "../config/env.js";
import mongoose from "mongoose";
import { writeBackup } from "../utils/backup.js";

const file = path.resolve(process.argv[2] || `plancrest-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.gz`);
await mongoose.connect(process.env.DATABASE, { serverSelectionTimeoutMS: 5000 });
await writeBackup(fs.createWriteStream(file, { mode: 0o600, flags: "wx" }));
await mongoose.disconnect();
console.log(`Saved ${file} (${(fs.statSync(file).size / 1024 / 1024).toFixed(1)} MB). It contains passwords and keys: keep it private.`);
