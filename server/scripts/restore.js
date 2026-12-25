// npm run restore <file> -- --replace
import path from "node:path";
import "../config/env.js";
import mongoose from "mongoose";
import { checkBackup, restoreBackup } from "../utils/backup.js";

const [file] = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
if (!file) {
  console.error("Which backup? npm run restore <file> -- --replace");
  process.exit(1);
}
const { createdAt, lines } = await checkBackup(path.resolve(file));
await mongoose.connect(process.env.DATABASE, { serverSelectionTimeoutMS: 5000 });
const people = await mongoose.connection.db.collection("users").countDocuments();
if (people > 0 && !process.argv.includes("--replace")) {
  console.error(`This backup is from ${createdAt} (${lines} lines). Restoring deletes everything PlanCrest has now, including ${people} accounts.\nTo go ahead, run it again with --replace.`);
  await mongoose.disconnect();
  process.exit(1);
}
const counts = await restoreBackup(path.resolve(file));
await mongoose.disconnect();
console.log(`Restored ${counts.documents} records and ${counts.files} files from ${createdAt}. Restart PlanCrest now.`);
