const test = require("node:test");
const assert = require("node:assert/strict");
const sanitizeBlogHtml = require("../lib/blog-sanitizer.cjs");
const {
  getClientIp,
  makeRateLimitKey,
  createMemoryRateLimiter,
} = require("../lib/request-guard.cjs");
const { mediaSignatureMatches } = require("../lib/media-signature.cjs");

test("blog sanitizer removes scripts and dangerous URL schemes", () => {
  const output = sanitizeBlogHtml(
    '<script>alert(1)</script><p>Safe</p><a href="javascript:alert(2)">bad</a>',
  );
  assert.doesNotMatch(output, /<script|javascript:/i);
  assert.match(output, /<p>Safe<\/p>/);
});

test("blog sanitizer hardens new-tab links", () => {
  const output = sanitizeBlogHtml('<a href="https://example.com" target="_blank">Open</a>');
  assert.match(output, /rel="noopener noreferrer"/);
});

test("client IP trusts Render Cloudflare header and ignores spoofable X-Forwarded-For", () => {
  assert.equal(
    getClientIp(
      { "cf-connecting-ip": "203.0.113.8", "x-forwarded-for": "198.51.100.1" },
      "127.0.0.1",
    ),
    "203.0.113.8",
  );
  assert.equal(
    getClientIp({ "x-forwarded-for": "198.51.100.2, 10.0.0.1" }, "127.0.0.1"),
    "127.0.0.1",
  );
  assert.equal(getClientIp({ "cf-connecting-ip": "not-an-ip" }, "127.0.0.1"), "127.0.0.1");
});

test("rate limit keys are opaque and scoped", () => {
  const first = makeRateLimitKey("login", "person@example.com");
  assert.equal(first, makeRateLimitKey("login", "person@example.com"));
  assert.notEqual(first, makeRateLimitKey("enquiry", "person@example.com"));
  assert.doesNotMatch(first, /person@example/);
});

test("memory rate limiter allows up to the configured limit and resets", () => {
  const limiter = createMemoryRateLimiter();
  assert.equal(limiter.consume("key", 2, 1000, 100).allowed, true);
  assert.equal(limiter.consume("key", 2, 1000, 200).allowed, true);
  assert.equal(limiter.consume("key", 2, 1000, 300).allowed, false);
  assert.equal(limiter.consume("key", 2, 1000, 1200).allowed, true);
});

test("media signatures are checked against declared MIME types", () => {
  assert.equal(
    mediaSignatureMatches(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]), "image/jpeg"),
    true,
  );
  assert.equal(mediaSignatureMatches(Buffer.from("GIF89a000"), "image/gif"), true);
  assert.equal(mediaSignatureMatches(Buffer.from("not an image"), "image/png"), false);
});

test("successful authentication can release its reserved rate-limit hit", () => {
  const limiter = createMemoryRateLimiter();
  assert.equal(limiter.consume("login", 2, 1000, 100).allowed, true);
  assert.equal(limiter.consume("login", 2, 1000, 200).allowed, true);
  assert.equal(limiter.release("login", 300), true);
  assert.equal(limiter.consume("login", 2, 1000, 400).allowed, true);
  assert.equal(limiter.consume("login", 2, 1000, 500).allowed, false);
});
