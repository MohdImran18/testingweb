const crypto = require("node:crypto");
const net = require("node:net");

function getClientIp(headers = {}, remoteAddress = "") {
  // Render's Cloudflare edge overwrites CF-Connecting-IP with the visitor IP.
  // Do not use X-Forwarded-For for security decisions: callers can supply values
  // that proxies may append to that chain.
  const cloudflareIp = String(headers["cf-connecting-ip"] || "").trim();
  if (net.isIP(cloudflareIp)) return cloudflareIp;

  const remote = String(remoteAddress || "").replace(/^::ffff:/, "");
  return net.isIP(remote) ? remote : "unknown";
}

function makeRateLimitKey(scope, identity) {
  return crypto
    .createHash("sha256")
    .update(`${scope}:${String(identity || "unknown")}`)
    .digest("hex");
}

function createMemoryRateLimiter({ maxEntries = 10000 } = {}) {
  const buckets = new Map();
  let calls = 0;

  function consume(key, limit, windowMs, now = Date.now()) {
    const current = buckets.get(key);
    let bucket;
    if (!current || current.resetAt <= now) {
      bucket = { count: 1, resetAt: now + windowMs };
      buckets.set(key, bucket);
    } else {
      current.count += 1;
      bucket = current;
    }

    calls += 1;
    if (calls % 256 === 0 || buckets.size > maxEntries) {
      for (const [bucketKey, value] of buckets) {
        if (value.resetAt <= now) buckets.delete(bucketKey);
      }
      while (buckets.size > maxEntries) buckets.delete(buckets.keys().next().value);
    }

    return {
      allowed: bucket.count <= limit,
      remaining: Math.max(0, limit - bucket.count),
      resetAt: bucket.resetAt,
    };
  }

  function release(key, now = Date.now()) {
    const current = buckets.get(key);
    if (!current || current.resetAt <= now) return false;
    current.count = Math.max(0, current.count - 1);
    if (current.count === 0) buckets.delete(key);
    return true;
  }

  return { consume, release, size: () => buckets.size };
}

module.exports = { getClientIp, makeRateLimitKey, createMemoryRateLimiter };
