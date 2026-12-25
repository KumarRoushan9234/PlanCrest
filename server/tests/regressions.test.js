import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";

// Required by config/env.js; the tests connect to an in-memory server instead
process.env.DATABASE = "mongodb://unused.invalid/plancrest";
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-1234";
process.env.NODE_ENV = "test";
process.env.EMAIL_USER = "";
process.env.EMAIL_PASS = "";

let mongod;
let app;
let models;
let signSessionToken;
let owner;
let member;
let viewer;
let outsider;
let workspace;
let project;

const PASSWORD = "Passw0rd!123";
const as = (user) => ({ Authorization: `Bearer ${signSessionToken(user)}` });
const api = (user) => ({
  get: (path) => request(app).get(`/api${path}`).set(as(user)),
  post: (path, body) => request(app).post(`/api${path}`).set(as(user)).send(body),
  put: (path, body) => request(app).put(`/api${path}`).set(as(user)).send(body),
  delete: (path) => request(app).delete(`/api${path}`).set(as(user)),
});
const newTask = async (title, extra = {}) => {
  const res = await api(owner).post(`/projects/${project._id}/tasks`, { title, ...extra });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.data;
};
const notificationsFor = (user, type) => models.Notification.find({ recipient: user._id, type }).lean();

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri("plancrest-regressions"));
  ({ default: app } = await import("../app.js"));
  models = await import("../models/index.js");
  await Promise.all(Object.values(models).map((model) => model.init()));
  ({ signSessionToken } = await import("../utils/session.js"));
  const { hashPassword } = await import("../utils/auth.js");
  const password = await hashPassword(PASSWORD);
  const makeUser = (name) => models.User.create({ name, email: `${name.split(" ")[0].toLowerCase()}@example.com`, password, isVerified: true });
  owner = await makeUser("Olive Owner");
  member = await makeUser("Mia Member");
  viewer = await makeUser("Vic Viewer");
  outsider = await makeUser("Otto Outsider");

  workspace = (await api(owner).post("/workspaces", { name: "Acme" })).body.data;
  project = (await api(owner).post(`/workspaces/${workspace._id}/projects`, { name: "Website", key: "WEB" })).body.data;
  for (const [user, role] of [[member, "member"], [viewer, "viewer"]]) {
    await models.WorkspaceMember.create({ workspace: workspace._id, user: user._id, role: "employee", status: "active" });
    await models.ProjectMember.create({ project: project._id, user: user._id, role });
  }
});

after(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

describe("rate limits", () => {
  it("counts each signed-in person separately, so one office can't lock itself out", async () => {
    const remaining = async () => Number(/remaining=(\d+)/.exec((await api(viewer).get("/workspaces")).headers.ratelimit)[1]);
    const before = await remaining();
    for (let i = 0; i < 3; i++) await api(owner).get("/workspaces");
    assert.equal(await remaining(), before - 1);
  });
});

describe("task keys", () => {
  it("lets two workspaces use the same project key", async () => {
    await newTask("First");
    const other = (await api(owner).post("/workspaces", { name: "Second" })).body.data;
    const twin = (await api(owner).post(`/workspaces/${other._id}/projects`, { name: "Website", key: "WEB" })).body.data;
    const res = await api(owner).post(`/projects/${twin._id}/tasks`, { title: "Also first" });
    assert.equal(res.status, 201);
    assert.equal(res.body.data.taskKey, "WEB-1");
  });

  it("numbers tasks created at the same moment", async () => {
    const created = await Promise.all(Array.from({ length: 8 }, (_, i) => newTask(`Parallel ${i}`)));
    assert.equal(new Set(created.map((t) => t.taskKey)).size, 8);
  });
});

describe("viewers are read only", () => {
  it("rejects every write a viewer could reach", async () => {
    const task = await newTask("Read only");
    const subtask = (await api(owner).post(`/tasks/${task._id}/subtasks`, { title: "Step" })).body.data;
    const label = (await api(owner).post(`/projects/${project._id}/labels`, { name: "Bug", color: "#ff0000" })).body.data;
    const board = (await api(owner).get(`/projects/${project._id}/boards`)).body.data[0];
    const column = (await api(owner).get(`/boards/${board._id}/columns`)).body.data[0];
    const v = api(viewer);
    const attempts = {
      createTask: v.post(`/projects/${project._id}/tasks`, { title: "No" }),
      addSubtask: v.post(`/tasks/${task._id}/subtasks`, { title: "No" }),
      editSubtask: v.put(`/subtasks/${subtask._id}`, { isCompleted: true }),
      deleteSubtask: v.delete(`/subtasks/${subtask._id}`),
      assign: v.post(`/tasks/${task._id}/assignments`, { userId: member._id }),
      createLabel: v.post(`/projects/${project._id}/labels`, { name: "No", color: "#000000" }),
      deleteLabel: v.delete(`/labels/${label._id}`),
      renameColumn: v.put(`/columns/${column._id}`, { name: "No" }),
    };
    for (const [name, attempt] of Object.entries(attempts)) assert.equal((await attempt).status, 403, name);
    assert.equal((await v.get(`/tasks/${task._id}`)).status, 200);
  });
});

describe("assignments", () => {
  it("notifies the person assigned, with a link the web app has", async () => {
    const task = await newTask("Assign me");
    const res = await api(owner).post(`/tasks/${task._id}/assignments`, { userId: member._id });
    assert.equal(res.status, 201);
    const [note] = (await notificationsFor(member, "task_assigned")).filter((n) => String(n.relatedTo.id) === task._id);
    assert.equal(note.link, `/project/${project._id}/task/${task._id}`);
  });

  it("can assign someone again after removing them", async () => {
    const task = await newTask("Again");
    const first = await api(owner).post(`/tasks/${task._id}/assignments`, { userId: member._id });
    await api(owner).delete(`/assignments/${first.body.data._id}`);
    assert.equal((await api(owner).post(`/tasks/${task._id}/assignments`, { userId: member._id })).status, 201);
  });

  it("refuses people outside the workspace", async () => {
    const task = await newTask("Members only");
    assert.equal((await api(owner).post(`/tasks/${task._id}/assignments`, { userId: outsider._id })).status, 400);
  });
});

describe("comments", () => {
  it("notifies people mentioned by name", async () => {
    const task = await newTask("Discuss");
    await api(owner).post(`/tasks/${task._id}/comments`, { content: "Can you look, @Mia Member?" });
    const notes = (await notificationsFor(member, "mention")).filter((n) => String(n.relatedTo.id) === task._id);
    assert.equal(notes.length, 1);
  });
});

describe("completing a task", () => {
  it("respects blockers from the general update route too", async () => {
    const blocker = await newTask("Blocker");
    const task = await newTask("Blocked");
    await api(owner).post(`/tasks/${task._id}/dependencies`, { blockedBy: blocker._id });
    assert.equal((await api(owner).put(`/tasks/${task._id}`, { status: "done" })).status, 409);
    await api(owner).put(`/tasks/${blocker._id}`, { status: "done" });
    const done = await api(owner).put(`/tasks/${task._id}`, { status: "done" });
    assert.equal(done.status, 200);
    assert.ok(done.body.data.completedAt);
    assert.equal(done.body.data.column.name, "Done");
  });

  it("saves and clears dates, estimate and labels", async () => {
    const task = await newTask("Plan me");
    const label = (await api(owner).post(`/projects/${project._id}/labels`, { name: "Docs", color: "#2563eb" })).body.data;
    const set = await api(owner).put(`/tasks/${task._id}`, { startDate: "2030-01-01", estimatedTime: { value: 3, unit: "hours" }, labels: [label._id] });
    assert.equal(set.body.data.estimatedTime.value, 3);
    assert.equal(set.body.data.labels[0].name, "Docs");
    const cleared = await api(owner).put(`/tasks/${task._id}`, { startDate: null, estimatedTime: null, labels: [] });
    assert.equal(cleared.body.data.startDate, null);
    assert.equal(cleared.body.data.estimatedTime?.value, undefined);
  });
});

describe("project list", () => {
  it("does not count tasks without a due date as overdue", async () => {
    const p = (await api(owner).post(`/workspaces/${workspace._id}/projects`, { name: "No dates", key: "NOD" })).body.data;
    await api(owner).post(`/projects/${p._id}/tasks`, { title: "Someday" });
    await api(owner).post(`/projects/${p._id}/tasks`, { title: "Late", dueDate: "2020-01-01" });
    const list = (await api(owner).get(`/workspaces/${workspace._id}/projects`)).body.data;
    assert.equal(list.find((x) => x._id === p._id).overdueCount, 1);
  });
});

describe("reminders", () => {
  it("reminds each assignee once per due date", async () => {
    const { sendDueReminders } = await import("../utils/reminders.js");
    const task = await newTask("Due soon", { dueDate: new Date(Date.now() + 6 * 3600e3).toISOString(), assignees: [member._id] });
    await sendDueReminders();
    await sendDueReminders();
    const notes = (await notificationsFor(member, "task_due")).filter((n) => String(n.relatedTo.id) === task._id);
    assert.equal(notes.length, 1);
  });
});

describe("sessions and accounts", () => {
  it("signs out other sessions when the password changes", async () => {
    const before = as(outsider);
    const res = await request(app).put("/api/change-password").set(before).send({ currentPassword: PASSWORD, newPassword: "Another-pass-1" });
    assert.equal(res.status, 200);
    assert.equal((await request(app).get("/api/current-user").set(before)).status, 401);
    const cookie = res.headers["set-cookie"][0].split(";")[0];
    assert.equal((await request(app).get("/api/current-user").set("Cookie", cookie)).status, 200);
  });

  it("drops a password set by someone who never verified the email", async () => {
    const { linkGoogleAccount } = await import("../controllers/firebaseAuth.js");
    const { hashPassword } = await import("../utils/auth.js");
    await models.User.create({ name: "Squatter", email: "victim@example.com", password: await hashPassword(PASSWORD), isVerified: false });
    await linkGoogleAccount({ uid: "g-1", email: "victim@example.com", name: "Victim" });
    const login = await request(app).post("/api/login").send({ email: "victim@example.com", password: PASSWORD });
    assert.equal(login.status, 400);
  });

  it("has no endpoint for sending someone else a notification", async () => {
    const res = await api(member).post("/notifications", { recipient: owner._id, type: "task_updated", title: "x", message: "x" });
    assert.equal(res.status, 404);
  });
});

describe("chat search", () => {
  it("hides private channels from people who aren't in them", async () => {
    await models.ChatChannel.create({ name: "#secret-plans", prefix: "general", category: "workspace", type: "private", workspace: workspace._id, members: [owner._id], createdBy: owner._id });
    const search = (user) => api(user).get(`/chat/workspaces/${workspace._id}/channels/search?query=secret`);
    assert.equal((await search(member)).body.data.length, 0);
    assert.equal((await search(owner)).body.data.length, 1);
  });

  it("treats the query as text, not a pattern", async () => {
    assert.equal((await api(owner).get(`/chat/workspaces/${workspace._id}/messages/search?query=(`)).status, 200);
  });
});

describe("importing tasks", () => {
  it("creates numbered tasks with their status and assignee, without notifying", async () => {
    const before = (await notificationsFor(member, "task_assigned")).length;
    const res = await api(owner).post(`/projects/${project._id}/tasks/import`, { csv: `Summary,Status,Assignee\nImported one,Done,${member.email}\nImported two,,nobody@elsewhere.test\n` });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.data.imported, 2);
    const [one, two] = await models.Task.find({ title: /^Imported/ }).sort({ taskNumber: 1 });
    assert.equal(one.status, "done");
    assert.ok(one.completedAt);
    assert.equal(two.taskNumber, one.taskNumber + 1);
    assert.equal(await models.TaskAssignment.countDocuments({ task: one._id, user: member._id }), 1);
    assert.equal((await notificationsFor(member, "task_assigned")).length, before);
  });

  it("is refused to a viewer", async () => {
    const res = await api(viewer).post(`/projects/${project._id}/tasks/import`, { csv: "Title\nSneaky\n" });
    assert.equal(res.status, 403);
  });
});
