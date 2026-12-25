import mongoose from "mongoose";
import Task from "../models/task.js";
import { getInstance } from "./instance.js";
import { seedProjectTemplates } from "./seedTemplates.js";

const RETRY_MS = 3000;
const ATTEMPTS = 20;

/** Connect, waiting for a database that is still starting (as it is when both start together). */
export const connectDatabase = async ({ attempts = ATTEMPTS } = {}) => {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await mongoose.connect(process.env.DATABASE, { serverSelectionTimeoutMS: 5000, connectTimeoutMS: 10000, socketTimeoutMS: 45000, maxPoolSize: 20 });
      return;
    } catch (error) {
      if (attempt >= attempts) throw error;
      console.log(`Waiting for the database (${error.message})`);
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
  }
};

/** Task keys used to be unique across every workspace; older databases still have that index. */
const dropGlobalTaskKeyIndex = async () => {
  const indexes = await Task.collection.indexes().catch(() => []);
  if (indexes.some((index) => index.name === "taskKey_1" && index.unique)) await Task.collection.dropIndex("taskKey_1");
};

/** Bring an older database up to date. Every step is safe to repeat, so it runs on each start. */
export const prepareDatabase = async () => {
  await dropGlobalTaskKeyIndex();
  await seedProjectTemplates();
  await getInstance({ fresh: true });
};
