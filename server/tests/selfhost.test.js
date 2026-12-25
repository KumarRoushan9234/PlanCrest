import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import mongoose from "mongoose";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";

// A brand-new installation: no secrets, no email, no users.
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "plancrest-test-"));
process.env.DATA_DIR = dataDir;
process.env.NODE_ENV = "production";
process.env.DATABASE = "mongodb://unused.invalid/plancrest";

const PASSWORD = "a-long-password-1";
const HOST = "plan.example.com";
let mongod;
let app;
let models;
let setupCode;
let owner; // cookie-holding agents
let ownerId;
let workspaceId;

const from = (agent) => ({
  get: (url) => agent.get(`/api${url}`).set("Host", HOST),
  send: (method, url, body) => agent[method](`/api${url}`).set("Host", HOST).set("Origin", `http://${HOST}`).send(body),
});
const client = () => from(request.agent(app));
const newPerson = async (name, extra = {}) => {
  const res = await owner.send("post", "/admin/people", { name, email: `${name.toLowerCase()}@example.com`, workspaceId, ...extra });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const person = client();
  const used = await person.send("post", `/welcome/${res.body.link.split("/").pop()}`, { password: PASSWORD });
  assert.equal(used.status, 200, JSON.stringify(used.body));
  return { ...res.body, api: person };
};

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri("plancrest-selfhost"));
  ({ default: app } = await import("../app.js"));
  models = await import("../models/index.js");
  await Promise.all(Object.values(models).map((model) => model.init()));
  ({ setupCode } = await import("../controllers/setup.js"));
});

after(async () => {
  await mongoose.disconnect();
  await mongod.stop();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

describe("first start", () => {
  it("makes its own secrets and keeps them", () => {
    const saved = JSON.parse(fs.readFileSync(path.join(dataDir, "secrets.json"), "utf8"));
    assert.ok(saved.JWT_SECRET.length >= 48);
    assert.equal(process.env.JWT_SECRET, saved.JWT_SECRET);
    assert.notEqual(saved.JWT_SECRET, saved.ENCRYPTION_KEY);
  });

  it("says it needs setting up and lets nobody register before that", async () => {
    const config = await client().get("/auth/config");
    assert.equal(config.body.setupNeeded, true);
    assert.equal((await client().send("post", "/register", { name: "Eve", email: "eve@example.com", password: PASSWORD })).status, 409);
  });

  it("refuses a wrong setup code", async () => {
    const res = await client().send("post", "/setup", { code: "nope", name: "Ola", email: "ola@example.com", password: PASSWORD, teamName: "Acme" });
    assert.equal(res.status, 403);
    assert.equal(await models.User.countDocuments(), 0);
  });

  it("creates the owner, a workspace and a session, without email", async () => {
    owner = client();
    const res = await owner.send("post", "/setup", { code: setupCode().toLowerCase(), name: "Ola", email: "ola@example.com", password: PASSWORD, teamName: "Acme", features: ["projects", "chat", "calendar", "documents", "integrations", "ai", "time", "reports", "automations"] });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.role, "admin");
    ownerId = res.body._id;
    const cookie = res.headers["set-cookie"][0];
    assert.match(cookie, /SameSite=Lax/);
    assert.doesNotMatch(cookie, /Secure/); // plain http here; a Secure cookie would never come back
    assert.equal((await owner.get("/current-user")).status, 200);
    const spaces = await owner.get("/workspaces");
    assert.equal(spaces.body.data.length, 1);
    workspaceId = spaces.body.data[0]._id;
    const config = await client().get("/auth/config");
    assert.equal(config.body.setupNeeded, false);
    assert.equal(config.body.choices, undefined);
    assert.ok(!config.body.features.includes("goals"));
  });

  it("can't be set up twice", async () => {
    const res = await client().send("post", "/setup", { code: setupCode(), name: "Eve", email: "eve@example.com", password: PASSWORD, teamName: "Evil" });
    assert.equal(res.status, 409);
  });
});

describe("addresses and cookies", () => {
  it("accepts its own address and refuses others", async () => {
    const agent = request(app);
    const post = (origin) => agent.post("/api/login").set("Host", HOST).set("Origin", origin).send({ email: "ola@example.com", password: PASSWORD });
    assert.equal((await post(`http://${HOST}`)).status, 200);
    assert.equal((await post("https://evil.example")).status, 403);
    assert.equal((await post("null")).status, 403);
  });

  it("marks the cookie Secure behind HTTPS", async () => {
    const res = await request(app).post("/api/login").set("Host", HOST).set("X-Forwarded-Proto", "https").set("Origin", `https://${HOST}`).send({ email: "ola@example.com", password: PASSWORD });
    assert.match(res.headers["set-cookie"][0], /Secure/);
  });
});

describe("accounts", () => {
  it("is honest that it can't email a reset code", async () => {
    const res = await client().send("post", "/forgot-password", { email: "ola@example.com" });
    assert.equal(res.status, 503);
    assert.equal(res.body.code, "EMAIL_OFF");
  });

  it("lets only added people in by default", async () => {
    const res = await client().send("post", "/register", { name: "Eve", email: "eve@example.com", password: PASSWORD });
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "INVITE_ONLY");
  });

  it("creates an account whose link works once", async () => {
    const res = await owner.send("post", "/admin/people", { name: "Mia", email: "Mia@Example.com", workspaceId, role: "employee" });
    assert.equal(res.status, 201);
    assert.equal(res.body.emailed, false);
    assert.match(res.body.link, new RegExp(`^http://${HOST}/welcome/`));
    const token = res.body.link.split("/").pop();
    const mia = client();
    assert.equal((await mia.get(`/welcome/${token}`)).body.email, "mia@example.com");
    assert.equal((await mia.send("post", `/welcome/${token}`, { password: "short" })).status, 400);
    assert.equal((await mia.send("post", `/welcome/${token}`, { password: PASSWORD })).status, 200);
    assert.equal((await mia.get("/workspaces")).body.data[0].role, "employee");
    assert.equal((await client().send("post", `/welcome/${token}`, { password: "another-password" })).status, 404);
    assert.equal((await client().send("post", "/login", { email: "mia@example.com", password: PASSWORD })).status, 200);
  });

  it("keeps the admin API to admins", async () => {
    const mia = client();
    await mia.send("post", "/login", { email: "mia@example.com", password: PASSWORD });
    for (const url of ["/admin/people", "/admin/settings", "/admin/system", "/admin/backup"]) {
      assert.equal((await mia.get(url)).status, 403, url);
      assert.equal((await client().get(url)).status, 401, url);
    }
    assert.equal((await mia.send("post", "/admin/people", { name: "X", email: "x@example.com" })).status, 403);
  });

  it("deactivates and brings back an account", async () => {
    const { person, api } = await newPerson("Dan");
    assert.equal((await owner.send("patch", `/admin/people/${person._id}`, { active: false })).body.person.status, "deactivated");
    assert.equal((await api.get("/current-user")).status, 401);
    assert.equal((await client().send("post", "/login", { email: "dan@example.com", password: PASSWORD })).status, 403);
    await owner.send("patch", `/admin/people/${person._id}`, { active: true });
    assert.equal((await client().send("post", "/login", { email: "dan@example.com", password: PASSWORD })).status, 200);
  });

  it("never loses its last admin", async () => {
    assert.equal((await owner.send("patch", `/admin/people/${ownerId}`, { admin: false })).status, 400);
    assert.equal((await owner.send("patch", `/admin/people/${ownerId}`, { active: false })).status, 400);
  });

  it("signs someone out everywhere", async () => {
    const { person, api } = await newPerson("Sue");
    assert.equal((await api.get("/current-user")).status, 200);
    await owner.send("post", `/admin/people/${person._id}/sign-out`);
    assert.equal((await api.get("/current-user")).status, 401);
  });

  it("lets an invited person register without an email code", async () => {
    const invite = await owner.send("post", `/workspaces/${workspaceId}/invite`, { email: "Ivy@example.com", role: "member" });
    assert.equal(invite.status, 201, JSON.stringify(invite.body));
    assert.equal(invite.body.data.emailed, false);
    assert.equal(invite.body.data.role, "employee");
    const { token } = invite.body.data;
    assert.equal((await client().send("post", "/register", { name: "Eve", email: "eve@example.com", password: PASSWORD, invite: token })).status, 403);
    const ivy = client();
    const res = await ivy.send("post", "/register", { name: "Ivy", email: "ivy@example.com", password: PASSWORD, invite: token });
    assert.equal(res.body.signedIn, true, JSON.stringify(res.body));
    // Registering through the link already joined them, so the link is used up
    assert.equal((await ivy.send("post", `/invitations/accept/${token}`)).status, 400);
    assert.equal((await ivy.get("/workspaces")).body.data.length, 1);
  });

  it("signs in as a made-up person only on a demo", async () => {
    assert.equal((await client().send("post", "/demo/sign-in", { person: "alex" })).status, 404);
    process.env.PLANCREST_DEMO = "1";
    try {
      // Reachable without a session: 404 here means no such demo account, not "sign in first"
      assert.equal((await client().send("post", "/demo/sign-in", { person: "alex" })).status, 404);
      assert.equal((await client().send("post", "/demo/sign-in", { person: "nobody" })).status, 404);
    } finally {
      delete process.env.PLANCREST_DEMO;
    }
  });

  it("asks for email before trusting a domain", async () => {
    const res = await owner.send("patch", "/admin/settings", { join: "domain", joinDomain: "example.com" });
    assert.equal(res.status, 400);
  });

  it("opens registration when asked to", async () => {
    await owner.send("patch", "/admin/settings", { join: "anyone" });
    const res = await client().send("post", "/register", { name: "Any", email: "any@example.org", password: PASSWORD });
    assert.equal(res.body.signedIn, true);
    await owner.send("patch", "/admin/settings", { join: "invited" });
  });
});

describe("features", () => {
  const CHECKS = {
    projects: "/workspaces/:w/projects",
    chat: "/chat/workspaces/:w/channels",
    calendar: "/workspaces/:w/calendar/events",
    documents: "/uploads/documents?workspaceId=:w",
    goals: "/workspaces/:w/goals",
    time: "/workspaces/:w/timesheet",
    reports: "/workspaces/:w/workload",
    integrations: "/integrations?workspaceId=:w",
    ai: "/ai/status",
  };

  for (const [key, url] of Object.entries(CHECKS)) {
    it(`refuses ${key} when it is off and serves it when it is on`, async () => {
      const get = () => owner.get(url.replace(":w", workspaceId));
      await owner.send("patch", "/admin/settings", { disabledFeatures: [key] });
      const off = await get();
      assert.equal(off.status, 404, JSON.stringify(off.body));
      assert.equal(off.body.code, "FEATURE_OFF");
      await owner.send("patch", "/admin/settings", { disabledFeatures: [] });
      assert.equal((await get()).status, 200);
    });
  }

  it("turns off what depends on projects too", async () => {
    await owner.send("patch", "/admin/settings", { disabledFeatures: ["projects"] });
    const { features } = (await client().get("/auth/config")).body;
    assert.deepEqual(features.sort(), ["calendar", "chat", "documents", "integrations"]);
    await owner.send("patch", "/admin/settings", { disabledFeatures: [] });
  });

  it("can be narrowed by one workspace without touching another", async () => {
    const other = (await owner.send("post", "/workspaces", { name: "Second" })).body.data._id;
    await owner.send("put", `/workspaces/${workspaceId}`, { disabledFeatures: ["goals", "nonsense"] });
    assert.equal((await owner.get(`/workspaces/${workspaceId}/goals`)).status, 404);
    assert.equal((await owner.get(`/workspaces/${other}/goals`)).status, 200);
    await owner.send("put", `/workspaces/${workspaceId}`, { disabledFeatures: [] });
  });
});

describe("services", () => {
  it("stores keys encrypted and never sends them back", async () => {
    const res = await owner.send("put", "/admin/services/ai", { values: { OPENROUTER_API_KEY: "sk-test-secret", OPENROUTER_MODELS: "some/model" } });
    assert.equal(res.status, 200);
    assert.ok(!JSON.stringify(res.body).includes("sk-test-secret"));
    assert.equal(res.body.services.find((s) => s.key === "ai").on, true);
    const raw = await mongoose.connection.db.collection("instances").findOne({ _id: "instance" });
    assert.ok(!JSON.stringify(raw).includes("sk-test-secret"));
    assert.equal((await owner.get("/ai/status")).body.enabled ?? (await owner.get("/ai/status")).body.data?.enabled, true);
    await owner.send("put", "/admin/services/ai", { values: { OPENROUTER_API_KEY: "", OPENROUTER_MODELS: "" } });
    assert.equal(process.env.OPENROUTER_API_KEY, undefined);
  });
});

describe("files", () => {
  it("keeps files on the server and opens them only for people who may see them", async () => {
    const project = (await owner.send("post", `/workspaces/${workspaceId}/projects`, { name: "Secret", key: "SEC" })).body.data;
    const login = async (email) => {
      const agent = request.agent(app);
      await agent.post("/api/login").set("Host", HOST).send({ email, password: PASSWORD });
      return agent;
    };
    const ola = await login("ola@example.com");
    const mia = await login("mia@example.com");
    const sent = await ola.post("/api/uploads/document").set("Host", HOST).field("workspaceId", workspaceId).field("projectId", project._id).attach("file", Buffer.from("plan <b>"), { filename: "plän.txt", contentType: "text/plain" });
    assert.equal(sent.status, 201, JSON.stringify(sent.body));
    const { url, originalName, _id } = sent.body.data;
    assert.equal(originalName, "plän.txt");

    const opened = await ola.get(url);
    assert.equal(opened.status, 200);
    assert.equal(opened.text, "plan <b>");
    assert.equal(opened.headers["x-content-type-options"], "nosniff");
    assert.equal((await mia.get(url)).status, 404);
    assert.equal((await request(app).get(url)).status, 401);

    // Naming someone else's file doesn't give access to it
    const channel = (await mia.get(`/api/chat/workspaces/${workspaceId}/channels`).set("Host", HOST)).body.data;
    const channelId = (Array.isArray(channel) ? channel : Object.values(channel).flat()).find((c) => c?._id)._id;
    const forged = await mia.post(`/api/chat/channels/${channelId}/messages`).set("Host", HOST).send({ content: "hi", attachments: [{ url, publicId: "x" }] });
    assert.equal(forged.status, 400, JSON.stringify(forged.body));

    assert.equal((await ola.delete(`/api/uploads/documents/${_id}`)).status, 200);
    assert.equal((await ola.get(url)).status, 404);
  });

  it("never shows HTML or SVG as a page", async () => {
    const agent = request.agent(app);
    await agent.post("/api/login").set("Host", HOST).send({ email: "ola@example.com", password: PASSWORD });
    for (const [name, type] of [["x.html", "text/html"], ["x.svg", "image/svg+xml"]]) {
      const sent = await agent.post("/api/uploads/document").field("workspaceId", workspaceId).attach("file", Buffer.from("<script>1</script>"), { filename: name, contentType: type });
      const opened = await agent.get(sent.body.data.url);
      assert.match(opened.headers["content-disposition"], /^attachment/, type);
      assert.match(opened.headers["content-security-policy"], /sandbox/);
    }
  });
});

describe("projects", () => {
  it("lets a new project take an archived one's key, and brings the old one back", async () => {
    const create = () => owner.send("post", `/workspaces/${workspaceId}/projects`, { name: "Web", key: "WEB" });
    const first = (await create()).body.data;
    assert.equal((await create()).status, 400);
    await owner.send("delete", `/projects/${first._id}`);
    assert.equal((await create()).status, 201);
    const archived = (await owner.get(`/workspaces/${workspaceId}/projects/archived`)).body.data;
    assert.equal(archived.length, 1);
    assert.equal((await owner.send("post", `/projects/${first._id}/restore`)).status, 200);
    assert.equal((await owner.get(`/projects/${first._id}`)).body.data.status, "active");
  });
});

describe("event reminders", () => {
  it("go out once, from the database, for people who haven't declined", async () => {
    const { sendEventReminders } = await import("../utils/reminders.js");
    const mia = await models.User.findOne({ email: "mia@example.com" });
    const start = new Date(Date.now() + 40 * 60_000);
    const res = await owner.send("post", `/workspaces/${workspaceId}/calendar/events`, { title: "Standup", startDate: start, endDate: new Date(+start + 1800_000), sendReminder: true, attendees: [{ user: mia._id }] });
    assert.equal(res.status, 201);
    const sent = () => models.Notification.countDocuments({ type: "event_reminder" });
    await sendEventReminders();
    assert.equal(await sent(), 0);
    const later = new Date(Date.now() + 15 * 60_000);
    await sendEventReminders(later);
    await sendEventReminders(later);
    assert.equal(await sent(), 2);
  });
});

describe("backup", () => {
  it("restores everything it saved and refuses a cut-off file", async () => {
    const { checkBackup, restoreBackup, writeBackup } = await import("../utils/backup.js");
    const file = path.join(dataDir, "backup.gz");
    await writeBackup(fs.createWriteStream(file));
    const users = await models.User.countDocuments();
    const stored = await models.StoredFile.findOne().lean();
    await models.User.deleteMany({});
    fs.rmSync(path.join(dataDir, "files"), { recursive: true });
    await checkBackup(file);
    await restoreBackup(file);
    assert.equal(await models.User.countDocuments(), users);
    assert.ok(fs.existsSync(path.join(dataDir, "files", String(stored._id).slice(-2), String(stored._id))));
    assert.ok((await models.User.findOne().lean()).createdAt instanceof Date);
    assert.equal((await owner.get("/current-user")).status, 200);

    const cut = path.join(dataDir, "cut.gz");
    fs.writeFileSync(cut, fs.readFileSync(file).subarray(0, 400));
    await assert.rejects(checkBackup(cut));
  });
});
