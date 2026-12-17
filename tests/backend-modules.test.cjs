const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { promisify } = require("node:util");
const { createStorage } = require("../server/storage");
const { createAuthService } = require("../server/auth");
const { createEmailService } = require("../server/email");

function makeStorageFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "clearbot-storage-"));
  const paths = {
    ENQUIRIES_FILE: path.join(dir, "enquiries.json"),
    STORE_FILE: path.join(dir, "admin-store.json"),
  };
  fs.writeFileSync(paths.ENQUIRIES_FILE, "[]\n");
  fs.writeFileSync(
    paths.STORE_FILE,
    JSON.stringify({
      users: [],
      leads: [],
      blogs: [],
      projects: [],
      categories: [],
      seo: [],
      activity: [],
      media: [],
      siteImages: [],
    }),
  );
  const readJsonFile = (file, fallback) => {
    try {
      return JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {
      return fallback;
    }
  };
  return {
    dir,
    storage: createStorage({
      fs,
      crypto,
      pool: null,
      useDatabase: false,
      paths,
      clean: (value, max = 1000) =>
        String(value ?? "")
          .trim()
          .slice(0, max),
      readJsonFile,
      hashPassword: async () => "test-hash",
    }),
    paths,
  };
}

test("storage adapter persists, reads, updates and deletes fallback records", async (t) => {
  const fixture = makeStorageFixture();
  t.after(() => fs.rmSync(fixture.dir, { recursive: true, force: true }));
  const { storage } = fixture;

  await storage.putRecord("blogs", { id: "blog-1", title: "First" });
  assert.deepEqual(await storage.getRecord("blogs", "blog-1"), { id: "blog-1", title: "First" });
  await storage.putRecord("blogs", { id: "blog-1", title: "Updated" });
  assert.equal((await storage.listRecords("blogs")).length, 1);
  assert.equal((await storage.getRecord("blogs", "blog-1")).title, "Updated");
  await storage.deleteRecord("blogs", "blog-1");
  assert.equal(await storage.getRecord("blogs", "blog-1"), null);
});

test("storage adapter keeps the enquiries export synchronized", async (t) => {
  const fixture = makeStorageFixture();
  t.after(() => fs.rmSync(fixture.dir, { recursive: true, force: true }));
  const lead = { id: "lead-1", fullName: "Test Lead" };
  await fixture.storage.saveLeadRecord(lead);
  assert.deepEqual(JSON.parse(fs.readFileSync(fixture.paths.ENQUIRIES_FILE, "utf8")), [lead]);
});

test("authentication service hashes passwords and signs expiring sessions", async () => {
  const users = new Map();
  const service = createAuthService({
    crypto,
    scrypt: promisify(crypto.scrypt),
    SESSION_TTL: 60_000,
    sessionSecret: "unit-test-session-secret-with-sufficient-entropy",
    json: () => {},
    getRecord: async (_collection, id) => users.get(id) || null,
    putRecord: async (_collection, record) => {
      users.set(record.id, record);
      return record;
    },
  });

  const hash = await service.hashPassword("a-long-test-password");
  assert.equal(await service.verifyPassword("a-long-test-password", hash), true);
  assert.equal(await service.verifyPassword("wrong-password", hash), false);

  const token = service.signSession("user-1");
  assert.equal(service.verifySession(token), "user-1");
  assert.equal(service.verifySession(`${token}tampered`), null);
  assert.equal(service.verifySession("not-a-session"), null);
});

test("cookie parser tolerates malformed percent-encoding and preserves valid cookies", () => {
  const service = createAuthService({
    crypto,
    scrypt: promisify(crypto.scrypt),
    SESSION_TTL: 60_000,
    sessionSecret: "unit-test-session-secret-with-sufficient-entropy",
    json: () => {},
    getRecord: async () => null,
    putRecord: async () => {},
  });
  const parsed = service.cookies({
    headers: { cookie: "broken=%E0%A4%A; cb_admin_session=valid-token; theme=dark" },
  });
  assert.equal(parsed.broken, "%E0%A4%A");
  assert.equal(parsed.cb_admin_session, "valid-token");
  assert.equal(parsed.theme, "dark");
});

test("email service reports unconfigured SMTP without throwing", async () => {
  const service = createEmailService({
    transporter: null,
    NOTIFY_TO: "ops@example.test",
    htmlEscape: String,
  });
  assert.equal(await service.sendEnquiryEmail({ id: "lead-1", fullName: "Test" }), false);
});

test("email service sends a formatted enquiry notification", async () => {
  let message;
  const service = createEmailService({
    transporter: {
      sendMail: async (payload) => {
        message = payload;
      },
    },
    NOTIFY_TO: "ops@example.test",
    htmlEscape: (value) => String(value).replaceAll("<", "&lt;").replaceAll(">", "&gt;"),
  });
  const sent = await service.sendEnquiryEmail({
    id: "lead-12345678",
    fullName: "<Customer>",
    email: "customer@example.test",
  });
  assert.equal(sent, true);
  assert.equal(message.to, "ops@example.test");
  assert.match(message.subject, /lead-123/);
  assert.match(message.html, /&lt;Customer&gt;/);
});
