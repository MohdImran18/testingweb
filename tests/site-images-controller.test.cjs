"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createSiteImageController } = require("../server/routes/site-images");

function fixture() {
  const records = new Map();
  const calls = [];
  const deps = {
    manifestPath: "manifest.json",
    readJsonFile: () => [{ id: "home::hero", page: "index.html", src: "hero.jpg", alt: "Hero" }],
    listRecords: async (collection) => (collection === "siteImages" ? [...records.values()] : []),
    getRecord: async (collection, id) => records.get(id) || null,
    putRecord: async (collection, record) => {
      records.set(record.id, record);
    },
    deleteRecord: async (collection, id) => {
      records.delete(id);
    },
    readBody: async (req) => req.body,
    clean: (value, max = 1000) =>
      String(value ?? "")
        .trim()
        .slice(0, max),
    json: (res, status, payload, headers) => {
      calls.push({ status, payload, headers });
      return calls.at(-1);
    },
    logActivity: async (...args) => calls.push({ activity: args }),
  };
  return { controller: createSiteImageController(deps), records, calls };
}

test("public site image endpoint returns only public override fields", async () => {
  const { controller, records, calls } = fixture();
  records.set("home::hero", {
    id: "home::hero",
    url: "/api/uploads/12345678901234567890",
    videoUrl: "",
  });
  await controller.getPublic({});
  assert.equal(calls[0].status, 200);
  assert.deepEqual(calls[0].payload.images[0], {
    id: "home::hero",
    url: "/api/uploads/12345678901234567890",
    videoUrl: "",
  });
});

test("admin image updates require content permissions", async () => {
  const { controller, calls } = fixture();
  await controller.handleAdmin({
    method: "GET",
    req: {},
    res: {},
    user: { email: "x@example.com" },
    canContent: false,
  });
  assert.equal(calls[0].status, 403);
});

test("admin image update rejects unknown slots and unsafe URLs", async () => {
  const { controller, calls } = fixture();
  const base = {
    method: "PUT",
    req: { body: { id: "missing", url: "/api/uploads/12345678901234567890" } },
    res: {},
    user: { email: "x@example.com" },
    canContent: true,
  };
  await controller.handleAdmin(base);
  assert.equal(calls[0].status, 404);
  await controller.handleAdmin({
    ...base,
    req: { body: { id: "home::hero", url: "https://evil.example/file.jpg" } },
  });
  assert.equal(calls[1].status, 400);
});

test("admin image update persists a validated media override and audit event", async () => {
  const { controller, records, calls } = fixture();
  const url = "/api/uploads/12345678901234567890";
  await controller.handleAdmin({
    method: "PUT",
    req: { body: { id: "home::hero", url } },
    res: {},
    user: { email: "admin@example.com" },
    canContent: true,
  });
  assert.equal(records.get("home::hero").url, url);
  assert.equal(calls[1].status, 200);
  assert.equal(calls[0].activity[1], "updated");
});

test("reset deletes empty overrides and records reset activity", async () => {
  const { controller, records, calls } = fixture();
  records.set("home::hero", { id: "home::hero", url: "/api/uploads/12345678901234567890" });
  await controller.handleAdmin({
    method: "PUT",
    req: { body: { id: "home::hero", url: "" } },
    res: {},
    user: { email: "admin@example.com" },
    canContent: true,
  });
  assert.equal(records.has("home::hero"), false);
  assert.equal(calls[0].activity[1], "reset");
});
