import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  detectPlatformFromUrl,
  validateAndParseMediaUrl,
} from "../src/services/validation.service";

describe("validation.service", () => {
  it("detects YouTube and Instagram domains accurately", () => {
    assert.equal(detectPlatformFromUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), "youtube");
    assert.equal(detectPlatformFromUrl("https://youtu.be/dQw4w9WgXcQ"), "youtube");
    assert.equal(detectPlatformFromUrl("https://youtube.com/shorts/abcDEF12345"), "youtube");
    assert.equal(detectPlatformFromUrl("https://www.instagram.com/reel/CxYz123AbC/"), "instagram");
    assert.equal(detectPlatformFromUrl("https://instagram.com/p/CxYz123AbC/"), "instagram");
    assert.equal(detectPlatformFromUrl("https://example.com/video"), null);
  });

  it("normalizes YouTube video, short-link, and Shorts URLs", () => {
    const watch = validateAndParseMediaUrl("https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=42s");
    assert.equal(watch.platform, "youtube");
    assert.equal(watch.contentType, "video");
    assert.equal(watch.normalizedUrl, "https://www.youtube.com/watch?v=dQw4w9WgXcQ");

    const shortLink = validateAndParseMediaUrl("youtu.be/dQw4w9WgXcQ");
    assert.equal(shortLink.platform, "youtube");
    assert.equal(shortLink.mediaId, "dQw4w9WgXcQ");
    assert.equal(shortLink.normalizedUrl, "https://www.youtube.com/watch?v=dQw4w9WgXcQ");

    const shorts = validateAndParseMediaUrl("https://youtube.com/shorts/aqz-KE-bpKQ?feature=share");
    assert.equal(shorts.contentType, "short");
    assert.equal(shorts.normalizedUrl, "https://www.youtube.com/shorts/aqz-KE-bpKQ");
  });

  it("normalizes Instagram Reels, posts, stories, and public profiles", () => {
    const reel = validateAndParseMediaUrl("https://www.instagram.com/reel/C8AbCdEf123/?igsh=xyz");
    assert.equal(reel.platform, "instagram");
    assert.equal(reel.contentType, "reel");
    assert.equal(reel.normalizedUrl, "https://www.instagram.com/reel/C8AbCdEf123/");

    const post = validateAndParseMediaUrl("https://instagram.com/p/C8AbCdEf123/");
    assert.equal(post.contentType, "post");

    const profile = validateAndParseMediaUrl("https://www.instagram.com/nasa/");
    assert.equal(profile.contentType, "profile");
    assert.equal(profile.username, "nasa");

    const story = validateAndParseMediaUrl("https://www.instagram.com/stories/nasa/12345/");
    assert.equal(story.contentType, "story");
  });

  it("rejects empty, unsupported, playlist, and malicious URLs", () => {
    assert.throws(() => validateAndParseMediaUrl("   "), /EMPTY_URL|paste/i);
    assert.throws(() => validateAndParseMediaUrl("javascript:alert(1)"), /http and https/i);
    assert.throws(() => validateAndParseMediaUrl("data:text/html,<script>"), /http and https/i);
    assert.throws(() => validateAndParseMediaUrl("https://evil.example.com/watch?v=dQw4w9WgXcQ"), /isn't supported/i);
    assert.throws(() => validateAndParseMediaUrl("http://127.0.0.1:8080/admin"), /port|Internal|Private/i);
    assert.throws(() => validateAndParseMediaUrl("https://user:pass@youtube.com/watch?v=dQw4w9WgXcQ"), /credentials/i);
    assert.throws(() => validateAndParseMediaUrl("https://www.youtube.com/playlist?list=PL123"), /Playlist/i);
    assert.throws(() => validateAndParseMediaUrl("https://www.instagram.com/explore/"), /couldn't recognize/i);
  });

  it("recognizes valid direct media file URLs while still rejecting internal hosts", () => {
    const mp4 = validateAndParseMediaUrl("https://cdn.example.com/sample/video.mp4");
    assert.equal(mp4.platform, "direct");
    assert.equal(mp4.contentType, "video");
    const mp3 = validateAndParseMediaUrl("https://cdn.example.com/audio/track.mp3");
    assert.equal(mp3.platform, "direct");
    assert.throws(() => validateAndParseMediaUrl("http://127.0.0.1/video.mp4"), /Private|Internal/i);
  });
});
