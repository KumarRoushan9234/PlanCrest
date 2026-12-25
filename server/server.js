import mongoose from "mongoose";
import app from "./app.js";
import { setupCode } from "./controllers/setup.js";
import { publicUrl } from "./config/env.js";
import { needsSetup } from "./utils/instance.js";
import { startReminders } from "./utils/reminders.js";
import { connectDatabase, prepareDatabase } from "./utils/startup.js";

const port = process.env.PORT || 8000;
const STOP_WITHIN_MS = 8000;

try {
  await connectDatabase();
  await prepareDatabase();
} catch (err) {
  console.error(`PlanCrest can't use its database: ${err.message}\nCheck DATABASE.`);
  process.exit(1);
}

const server = app.listen(port, async () => {
  console.log(`PlanCrest is running on port ${port}`);
  if (await needsSetup()) console.log(`\n  Finish setting up:  ${publicUrl()}/setup\n  Setup code:         ${setupCode()}\n`);
});

const stopReminders = startReminders();

const shutdown = (signal) => {
  console.log(`${signal} received, shutting down`);
  stopReminders();
  server.close(() => mongoose.connection.close().then(() => process.exit(0)));
  // Chat keeps a connection open per person; don't wait for them to leave
  server.closeIdleConnections();
  setTimeout(() => server.closeAllConnections(), 1000).unref();
  setTimeout(() => process.exit(0), STOP_WITHIN_MS).unref();
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
