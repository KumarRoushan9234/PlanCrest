import fs from "node:fs";
import path from "node:path";
import { once } from "node:events";
import { StringDecoder } from "node:string_decoder";
import { createGunzip, createGzip } from "node:zlib";
import mongoose from "mongoose";
import { dataDir, secretsFile } from "../config/env.js";

/*
 * A backup is one gzip file of JSON lines: a header, then every database
 * document, every uploaded file, and the generated secrets that decrypt
 * connected accounts. It holds everything, so treat it like a password.
 */

const FORMAT = "plancrest-backup";
const FORMAT_VERSION = 1;
const CHUNK_BYTES = 512 * 1024;
const BATCH = 500;
const FILE_ID = /^[a-f0-9]{24}$/;
const { EJSON } = mongoose.mongo.BSON;
const filesDir = path.join(dataDir, "files");

const storedFiles = async () => {
  const entries = await fs.promises.readdir(filesDir, { recursive: true, withFileTypes: true }).catch(() => []);
  return entries.filter((e) => e.isFile() && FILE_ID.test(e.name)).map((e) => path.join(e.parentPath, e.name));
};

/** Write a backup to any stream. Reads a piece at a time, so memory stays low. */
export const writeBackup = async (output) => {
  const gzip = createGzip();
  gzip.pipe(output);
  let broken = null;
  output.on("error", (error) => {
    broken = error;
    gzip.destroy();
  });
  const line = async (value) => {
    if (broken || output.destroyed) throw broken || new Error("The download was stopped");
    if (!gzip.write(`${value}\n`)) await Promise.race([once(gzip, "drain"), once(output, "close")]);
  };

  await line(JSON.stringify({ format: FORMAT, version: FORMAT_VERSION, createdAt: new Date() }));
  if (fs.existsSync(secretsFile)) await line(JSON.stringify({ secrets: JSON.parse(fs.readFileSync(secretsFile, "utf8")) }));

  const { db } = mongoose.connection;
  for (const { name } of await db.listCollections({ type: "collection" }).toArray()) {
    if (name.startsWith("system.")) continue;
    for await (const doc of db.collection(name).find()) {
      await line(`{"collection":${JSON.stringify(name)},"doc":${EJSON.stringify(doc, { relaxed: false })}}`);
    }
  }
  for (const file of await storedFiles()) {
    for await (const chunk of fs.createReadStream(file, { highWaterMark: CHUNK_BYTES })) {
      await line(JSON.stringify({ file: path.basename(file), data: chunk.toString("base64") }));
    }
  }
  await line(JSON.stringify({ end: true }));
  gzip.end();
  await once(output, "finish");
};

/** The lines of a backup, one at a time. Throws if the file is missing or cut short. */
async function* readLines(file) {
  await fs.promises.access(file);
  const decoder = new StringDecoder("utf8");
  let rest = "";
  for await (const chunk of fs.createReadStream(file).pipe(createGunzip())) {
    const lines = (rest + decoder.write(chunk)).split("\n");
    rest = lines.pop();
    yield* lines;
  }
  if (rest) yield rest;
}

/** Read the whole file once before touching anything: a cut-off download must not replace good data. */
export const checkBackup = async (file) => {
  let first = null;
  let last = "";
  let lines = 0;
  for await (const text of readLines(file)) {
    first ??= JSON.parse(text);
    last = text;
    lines += 1;
  }
  if (first?.format !== FORMAT) throw new Error("This isn't a PlanCrest backup");
  if (first.version > FORMAT_VERSION) throw new Error("This backup was made by a newer PlanCrest. Update first.");
  if (last !== '{"end":true}') throw new Error("This backup is incomplete");
  return { createdAt: first.createdAt, lines };
};

/** Replace this installation's data with a checked backup. */
export const restoreBackup = async (file) => {
  const { db } = mongoose.connection;
  for (const { name } of await db.listCollections({ type: "collection" }).toArray()) {
    if (!name.startsWith("system.")) await db.collection(name).deleteMany({});
  }
  await fs.promises.rm(filesDir, { recursive: true, force: true });

  let batch = [];
  let current = "";
  const counts = { documents: 0, files: 0 };
  const flush = async () => {
    if (batch.length) await db.collection(current).insertMany(batch, { ordered: false });
    counts.documents += batch.length;
    batch = [];
  };
  let lastFile = "";
  for await (const text of readLines(file)) {
    if (text.startsWith('{"collection"')) {
      const { collection, doc } = EJSON.parse(text, { relaxed: false });
      if (collection !== current || batch.length >= BATCH) {
        await flush();
        current = collection;
      }
      batch.push(doc);
      continue;
    }
    const entry = JSON.parse(text);
    if (entry.secrets) {
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(secretsFile, JSON.stringify(entry.secrets, null, 2), { mode: 0o600 });
    }
    if (entry.file && FILE_ID.test(entry.file)) {
      const target = path.join(filesDir, entry.file.slice(-2), entry.file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.appendFileSync(target, Buffer.from(entry.data, "base64"));
      if (entry.file !== lastFile) counts.files += 1;
      lastFile = entry.file;
    }
  }
  await flush();
  return counts;
};
