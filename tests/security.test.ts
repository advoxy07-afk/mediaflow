import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  checkRateLimit,
  isAllowedThumbnailHost,
  isPrivateOrReservedIp,
  resetRateLimitsForTest,
  sanitizeError,
  sanitizeFilename,
  validateSafeExternalUrl,
} from "../src/lib/security";
import { parseImageMeta, sniffMimeType } from "../src/lib/image-meta";
import { MediaflowError } from "../src/lib/types";

describe("security helpers", () => {
  it("blocks private, loopback, link-local, and metadata IPs", () => {
    assert.equal(isPrivateOrReservedIp("127.0.0.1"), true);
    assert.equal(isPrivateOrReservedIp("10.0.0.5"), true);
    assert.equal(isPrivateOrReservedIp("172.16.12.1"), true);
    assert.equal(isPrivateOrReservedIp("192.168.1.10"), true);
    assert.equal(isPrivateOrReservedIp("169.254.169.254"), true);
    assert.equal(isPrivateOrReservedIp("::1"), true);
    assert.equal(isPrivateOrReservedIp("fc00::1"), true);
    assert.equal(isPrivateOrReservedIp("::ffff:127.0.0.1"), true);
    assert.equal(isPrivateOrReservedIp("8.8.8.8"), false);
    assert.equal(isPrivateOrReservedIp("142.250.190.46"), false);
  });

  it("blocks SSRF target hosts and non-standard ports", () => {
    assert.throws(() => validateSafeExternalUrl("http://localhost/secret"), /Internal/i);
    assert.throws(() => validateSafeExternalUrl("http://169.254.169.254/latest/meta-data/"), /Private/i);
    assert.throws(() => validateSafeExternalUrl("https://metadata.google.internal/computeMetadata/"), /Internal/i);
    assert.throws(() => validateSafeExternalUrl("https://youtube.com:8443/watch?v=dQw4w9WgXcQ"), /ports/i);
    assert.equal(validateSafeExternalUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ").hostname, "www.youtube.com");
  });

  it("allowlists only YouTube and Meta thumbnail CDN hosts", () => {
    assert.equal(isAllowedThumbnailHost("i.ytimg.com"), true);
    assert.equal(isAllowedThumbnailHost("img.youtube.com"), true);
    assert.equal(isAllowedThumbnailHost("scontent.cdninstagram.com"), true);
    assert.equal(isAllowedThumbnailHost("evil.com"), false);
    assert.equal(isAllowedThumbnailHost("cdninstagram.com.evil.com"), false);
  });

  it("sanitizes filenames against path traversal and special characters", () => {
    assert.equal(sanitizeFilename("../../etc/passwd"), "passwd");
    assert.equal(sanitizeFilename("My Video: 4K / HDR!", "jpg"), "My-Video-4K-HDR.jpg");
    assert.equal(sanitizeFilename("clean-name.png", "png"), "clean-name.png");
    assert.equal(sanitizeFilename("///"), "mediaflow-export");
  });

  it("enforces rate limiting per key and resets cleanly", () => {
    resetRateLimitsForTest();
    assert.equal(checkRateLimit("test:1", { max: 2, windowMs: 10_000 }).allowed, true);
    assert.equal(checkRateLimit("test:1", { max: 2, windowMs: 10_000 }).allowed, true);
    assert.equal(checkRateLimit("test:1", { max: 2, windowMs: 10_000 }).allowed, false);
    assert.equal(checkRateLimit("test:2", { max: 2, windowMs: 10_000 }).allowed, true);
  });

  it("sanitizes unexpected errors without leaking stack traces or internals", () => {
    const internal = sanitizeError(new Error("SECRET_DB_PASSWORD=abc at /root/server.ts"));
    assert.equal(internal.status, 500);
    assert.equal(internal.body.error.code, "INTERNAL_ERROR");
    assert.equal(internal.body.error.message.includes("SECRET_DB_PASSWORD"), false);

    const domainErr = sanitizeError(
      new MediaflowError("INVALID_URL", "Bad link", { status: 400 })
    );
    assert.equal(domainErr.status, 400);
    assert.equal(domainErr.body.error.code, "INVALID_URL");
  });
});

describe("image-meta binary parser", () => {
  it("parses PNG dimensions and sniffs MIME accurately", () => {
    const png = Buffer.alloc(24);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png, 0);
    png.writeUInt32BE(13, 8);
    png.write("IHDR", 12, "ascii");
    png.writeUInt32BE(1280, 16);
    png.writeUInt32BE(720, 20);

    const meta = parseImageMeta(png);
    assert.deepEqual(meta, { mimeType: "image/png", format: "PNG", width: 1280, height: 720 });
    assert.equal(sniffMimeType(png), "image/png");
    assert.equal(sniffMimeType(Buffer.from("not an image at all")), null);
  });
});
