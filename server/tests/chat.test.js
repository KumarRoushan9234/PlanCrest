import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";

process.env.JWT_SECRET = "test-secret-that-is-long-enough-for-signing-1";
process.env.ENCRYPTION_KEY = "test-encryption-key-that-is-long-enough-1";
process.env.CLIENT_URL = "http://localhost:5173";
process.env.NODE_ENV = "test";

let mongod;
let app;
let models;
let sign;
let workspace;
let project;
let general;
const people = {};

const api = (name) => {
  const token = sign(people[name]);
  const call = (method) => (url, body) => request(app)[method](`/api${url}`).set("Cookie", `token=${token}`).send(body);
  return { get: call("get"), post: call("post"), patch: call("patch"), put: call("put"), delete: call("delete") };
};
const data = async (call, status = 200) => {
  const res = await call;
  assert.equal(res.status, status, JSON.stringify(res.body));
  return res.body.data;
};
const channelsOf = (name) => data(api(name).get(`/chat/workspaces/${workspace._id}/channels`));

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri("plancrest-chat"));
  ({ default: app } = await import("../app.js"));
  models = await import("../models/index.js");
  await Promise.all(Object.values(models).map((model) => model.init()));
  ({ signSessionToken: sign } = await import("../utils/session.js"));
  const { updateInstance } = await import("../utils/instance.js");
  await updateInstance({ setupAt: new Date() });
  for (const name of ["Olga Owner", "Max Member", "Kim Client", "Una Outsider"]) {
    people[name.split(" ")[0].toLowerCase()] = await models.User.create({ name, email: `${name.split(" ")[0].toLowerCase()}@example.com`, password: "x".repeat(20), isVerified: true });
  }
  workspace = await data(api("olga").post("/workspaces", { name: "Acme" }), 201);
  const { joinWorkspace } = await import("../controllers/invitations.js");
  await joinWorkspace({ workspaceId: workspace._id, userId: people.max._id, role: "employee" });
  await joinWorkspace({ workspaceId: workspace._id, userId: people.kim._id, role: "client" });
  project = await data(api("olga").post(`/workspaces/${workspace._id}/projects`, { name: "Launch", key: "LCH" }), 201);
  general = (await channelsOf("olga")).find((c) => c.category === "workspace");
});

after(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

describe("who sees a channel", () => {
  it("shows a project's channel only to the project's people", async () => {
    const own = (await channelsOf("olga")).find((c) => c.category === "project");
    assert.ok(own);
    assert.ok(!(await channelsOf("max")).some((c) => c._id === own._id));
    assert.equal((await api("max").get(`/chat/channels/${own._id}/messages`)).status, 404);
    assert.equal((await api("max").post(`/chat/channels/${own._id}/messages`, { content: "hi" })).status, 404);

    await data(api("olga").post(`/projects/${project._id}/members`, { userId: people.max._id, role: "member" }), 201);
    assert.ok((await channelsOf("max")).some((c) => c._id === own._id));
    await data(api("max").get(`/chat/channels/${own._id}/messages`));

    assert.equal((await api("olga").delete(`/projects/${project._id}/members/${people.max._id}`)).status, 200);
    assert.ok(!(await channelsOf("max")).some((c) => c._id === own._id));
    await data(api("olga").post(`/projects/${project._id}/members/bulk`, { userIds: [people.max._id] }), 201);
  });

  it("never puts someone from outside in a channel, project or conversation", async () => {
    const una = people.una._id;
    const made = await data(api("max").post(`/chat/workspaces/${workspace._id}/channels`, { name: "#plans", category: "feature", type: "private", members: [una, people.olga._id] }), 201);
    assert.equal(made.name, "plans");
    assert.deepEqual(made.members.map((m) => m.name).sort(), ["Max Member", "Olga Owner"]);
    assert.equal((await api("max").post(`/chat/channels/${made._id}/members`, { userId: una })).status, 404);
    assert.equal((await api("max").post(`/chat/workspaces/${workspace._id}/direct-messages`, { userId: una })).status, 404);
    assert.equal((await api("olga").post(`/projects/${project._id}/members`, { userId: una, role: "member" })).status, 400);
    assert.equal((await api("una").get(`/chat/channels/${made._id}/messages`)).status, 403);
    assert.equal((await api("kim").get(`/chat/channels/${made._id}/messages`)).status, 404);
  });

  it("needs a name and a real choice of people", async () => {
    const create = (body) => api("max").post(`/chat/workspaces/${workspace._id}/channels`, body);
    assert.equal((await create({ name: " # ", category: "workspace" })).status, 400);
    assert.equal((await create({ name: "x", category: "direct" })).status, 400);
    assert.equal((await api("kim").post(`/chat/workspaces/${workspace._id}/channels`, { name: "x", category: "workspace" })).status, 403);
  });
});

describe("messages", () => {
  it("counts unread for others, and rings a bell only for mentions and direct messages", async () => {
    const bells = () => models.Notification.countDocuments({ recipient: people.max._id });
    const before = await bells();
    const send = (content) => data(api("olga").post(`/chat/channels/${general._id}/messages`, { content }), 201);
    await Promise.all(["one", "two", "three"].map(send));
    assert.equal((await channelsOf("max")).find((c) => c._id === general._id).unreadCount, 3);
    assert.equal((await channelsOf("olga")).find((c) => c._id === general._id).unreadCount, 0);
    assert.equal(await bells(), before);

    const message = await send("over to @max member");
    assert.deepEqual(message.mentions.map((m) => m.name), ["Max Member"]);
    await new Promise((done) => setTimeout(done, 100));
    assert.equal(await bells(), before + 1);

    await data(api("max").post(`/chat/channels/${general._id}/read`));
    assert.equal((await channelsOf("max")).find((c) => c._id === general._id).unreadCount, 0);

    const dm = await data(api("olga").post(`/chat/workspaces/${workspace._id}/direct-messages`, { userId: people.max._id }));
    await data(api("olga").post(`/chat/channels/${dm._id}/messages`, { content: "psst" }), 201);
    await new Promise((done) => setTimeout(done, 100));
    assert.equal(await bells(), before + 2);
  });

  it("toggles pins and reactions, and lets only the author edit or delete", async () => {
    const { _id } = await data(api("olga").post(`/chat/channels/${general._id}/messages`, { content: "ship it" }), 201);
    const url = `/chat/messages/${_id}`;
    assert.equal((await data(api("max").post(`${url}/pin`))).isPinned, true);
    assert.equal((await data(api("max").post(`${url}/pin`))).isPinned, false);
    assert.equal((await data(api("max").post(`${url}/reactions`, { emoji: "🎉" }))).reactions[0].count, 1);
    assert.equal((await data(api("olga").post(`${url}/reactions`, { emoji: "🎉" }))).reactions[0].count, 2);
    await data(api("olga").post(`${url}/reactions`, { emoji: "🎉" }));
    assert.equal((await data(api("max").post(`${url}/reactions`, { emoji: "🎉" }))).reactions.length, 0);
    assert.equal((await api("max").post(`${url}/reactions`, { emoji: "<img>" })).status, 400);

    assert.equal((await api("max").patch(url, { content: "no" })).status, 403);
    assert.equal((await api("max").delete(url)).status, 403);
    assert.equal((await data(api("olga").patch(url, { content: "shipped" }))).isEdited, true);
    await data(api("olga").delete(url));
    assert.ok(!(await data(api("olga").get(`/chat/channels/${general._id}/messages`))).some((m) => m._id === _id));
  });

  it("finds messages only in channels that person can open", async () => {
    const secret = (await channelsOf("max")).find((c) => c.name === "plans");
    await data(api("max").post(`/chat/channels/${secret._id}/messages`, { content: "the zebra budget" }), 201);
    const find = async (name) => (await data(api(name).get(`/chat/workspaces/${workspace._id}/messages/search?query=ZEBRA`))).length;
    assert.equal(await find("olga"), 1);
    assert.equal(await find("kim"), 0);
  });
});

describe("a task's discussion", () => {
  it("can be written, edited, reacted to and deleted by the project's people", async () => {
    const board = await models.Board.findOne({ project: project._id });
    const task = await data(api("olga").post(`/projects/${project._id}/tasks`, { title: "Talk", board: board?._id }), 201);
    const thread = (name) => api(name).get(`/chat/tasks/${task._id}/thread`);
    assert.equal((await thread("kim")).status, 403);
    const sent = await data(api("max").post(`/chat/tasks/${task._id}/thread/messages`, { content: "hello" }), 201);
    await data(api("max").patch(`/chat/messages/${sent._id}`, { content: "hello again" }));
    await data(api("olga").post(`/chat/messages/${sent._id}/reactions`, { emoji: "👍" }));
    assert.equal((await api("kim").post(`/chat/messages/${sent._id}/reactions`, { emoji: "👍" })).status, 403);
    const { messages } = await data(thread("olga"));
    assert.equal(messages.length, 1);
    assert.equal(messages[0].content, "hello again");
    await data(api("max").delete(`/chat/messages/${sent._id}`));
    assert.equal((await data(thread("olga"))).messages.length, 0);
  });
});

describe("live updates", () => {
  const stream = (server, name) =>
    new Promise((resolve, reject) => {
      const events = [];
      const req = http.get({ port: server.address().port, path: `/api/workspaces/${workspace._id}/events`, headers: { Cookie: `token=${sign(people[name])}` } }, (res) => {
        if (res.statusCode !== 200) return resolve({ status: res.statusCode, close: () => req.destroy() });
        const open = { status: 200, events, ended: false, close: () => req.destroy() };
        res.on("data", (chunk) => {
          for (const line of String(chunk).split("\n")) if (line.startsWith("data: ")) events.push(JSON.parse(line.slice(6)));
          resolve(open);
        });
        res.on("end", () => (open.ended = true));
      });
      req.on("error", reject);
    });

  it("reach the right people, and stop when someone is removed", async () => {
    const server = app.listen(0);
    try {
      const [max, kim, una] = await Promise.all(["max", "kim", "una"].map((name) => stream(server, name)));
      assert.equal(una.status, 403);
      const plans = (await channelsOf("max")).find((c) => c.name === "plans");
      await data(api("olga").post(`/chat/channels/${plans._id}/messages`, { content: "live" }), 201);
      await data(api("olga").post(`/projects/${project._id}/tasks`, { title: "Live task" }), 201);
      await new Promise((done) => setTimeout(done, 100));
      assert.equal(max.events.find((e) => e.type === "new_message").message.content, "live");
      assert.ok(!kim.events.some((e) => e.type === "new_message"));
      assert.deepEqual(kim.events.find((e) => e.type === "project_changed"), { type: "project_changed", projectId: project._id });

      assert.equal((await api("olga").delete(`/workspaces/${workspace._id}/members/${people.max._id}`)).status, 200);
      await new Promise((done) => setTimeout(done, 100));
      assert.equal(max.ended, true);
      assert.equal(kim.ended, false);
      assert.equal((await api("max").get(`/chat/workspaces/${workspace._id}/channels`)).status, 403);
      assert.ok(!(await models.ChatChannel.exists({ workspace: workspace._id, category: { $ne: "direct" }, members: people.max._id })));
      kim.close();
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });
});
