import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  convertAudioBuffer,
  convertImageBuffer,
  detectFfmpeg,
  probeMediaBuffer,
} from "../src/services/file.service";
import { mediaService } from "../src/services/media.service";

const execFileAsync = promisify(execFile);

describe("real backend integration", () => {
  it("reports real FFmpeg capabilities and platform adapters", async () => {
    const caps = await mediaService.getCapabilities();
    assert.equal(caps.ffmpeg.available, true);
    assert.equal(caps.platforms.length, 3);
    assert.ok(caps.platforms.some((p) => p.platform === "youtube"));
    assert.ok(caps.platforms.some((p) => p.platform === "instagram"));
    assert.ok(caps.platforms.some((p) => p.platform === "direct"));
  });

  it("inspects a real YouTube video via oEmbed and verifies CDN thumbnails", async () => {
    const res = await mediaService.inspectUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    assert.equal(res.platform, "youtube");
    assert.ok(res.title.length > 0);
    assert.ok(res.authorName);
    assert.ok(res.options.some((o) => o.kind === "image" && o.available));
    assert.ok(res.options.some((o) => o.kind === "metadata" && o.available));
    assert.equal(res.cached, false);

    // Second call should hit TTL cache
    const cached = await mediaService.inspectUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    assert.equal(cached.cached, true);
  });

  it("returns honest restriction disclosure for Instagram without META_OEMBED_TOKEN", async () => {
    const res = await mediaService.inspectUrl("https://www.instagram.com/reel/C8AbCdEf123/");
    assert.equal(res.platform, "instagram");
    assert.equal(res.contentType, "reel");
    assert.ok(res.limitation);
    assert.ok(res.limitation.description.includes("META_OEMBED_TOKEN"));
  });

  it("generates stateless JSON metadata export download URL", async () => {
    const job = await mediaService.processMedia(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "yt-metadata-json"
    );
    assert.equal(job.status, "ready");
    assert.ok(job.downloadUrl?.startsWith("/api/media/download?"));
    assert.ok(job.fileName?.endsWith(".json"));
  });

  it("converts real audio and image buffers with FFmpeg and probes with ffprobe", async () => {
    const ff = await detectFfmpeg();
    assert.equal(ff.available, true);

    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "mf-test-"));
    try {
      const wavPath = path.join(tmpDir, "tone.wav");
      const pngPath = path.join(tmpDir, "swatch.png");

      await execFileAsync("ffmpeg", [
        "-hide_banner",
        "-loglevel",
        "error",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:duration=1",
        "-y",
        wavPath,
      ]);
      await execFileAsync("ffmpeg", [
        "-hide_banner",
        "-loglevel",
        "error",
        "-f",
        "lavfi",
        "-i",
        "color=c=0x6C9EFF:s=320x180:d=1",
        "-frames:v",
        "1",
        "-y",
        pngPath,
      ]);

      const wavBuf = await fs.readFile(wavPath);
      const mp3 = await convertAudioBuffer(wavBuf, "tone.wav", "mp3", 128);
      assert.equal(mp3.mimeType, "audio/mpeg");
      assert.ok(mp3.buffer.length > 1000);

      const audioReport = await probeMediaBuffer(mp3.buffer, mp3.safeName, mp3.mimeType);
      assert.equal(audioReport.kind, "audio");
      assert.equal(audioReport.codec, "mp3");
      assert.ok((audioReport.durationSeconds ?? 0) > 0.5);

      const pngBuf = await fs.readFile(pngPath);
      const webp = await convertImageBuffer(pngBuf, "webp", 160);
      assert.equal(webp.mimeType, "image/webp");
      const imgReport = await probeMediaBuffer(webp.buffer, "swatch.webp", "image/webp");
      assert.equal(imgReport.kind, "image");
      assert.equal(imgReport.width, 160);
      assert.equal(imgReport.height, 90);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});
