import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import crypto from "node:crypto";
import { serverConfig } from "@/lib/config";
import { parseImageMeta } from "@/lib/image-meta";
import { sanitizeFilename } from "@/lib/security";
import { MediaflowError, type UtilityFileReport } from "@/lib/types";

const execFileAsync = promisify(execFile);

let cachedFfmpegInfo: { available: boolean; version?: string; checkedAt: number } | null = null;
let cachedYtdlpInfo: { available: boolean; checkedAt: number } | null = null;

export async function ensureTempDir(): Promise<string> {
  const dir = serverConfig.tempDir;
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  return dir;
}

export async function cleanupExpiredTempFiles(maxAgeMs = serverConfig.tempTtlMs): Promise<number> {
  let removed = 0;
  try {
    const dir = serverConfig.tempDir;
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const now = Date.now();
    await Promise.all(
      entries.map(async (entry) => {
        const fullPath = path.join(dir, entry.name);
        try {
          const stat = await fs.stat(fullPath);
          if (now - stat.mtimeMs > maxAgeMs) {
            await fs.rm(fullPath, { recursive: true, force: true });
            removed += 1;
          }
        } catch {
          // Ignore raced deletions
        }
      })
    );
  } catch {
    // Directory may not exist yet
  }
  return removed;
}

export async function writeTempFile(
  buffer: Buffer,
  fileName: string,
  ext?: string
): Promise<{ filePath: string; safeName: string; sizeBytes: number }> {
  if (buffer.length > serverConfig.maxDownloadBytes) {
    throw new MediaflowError(
      "FILE_TOO_LARGE",
      `This file exceeds the server limit of ${Math.round(
        serverConfig.maxDownloadBytes / (1024 * 1024)
      )} MB.`,
      { status: 413 }
    );
  }
  const dir = await ensureTempDir();
  const safeName = sanitizeFilename(fileName, ext);
  const id = crypto.randomBytes(12).toString("hex");
  const filePath = path.join(dir, `${id}-${safeName}`);
  await fs.writeFile(filePath, buffer, { mode: 0o600 });
  return { filePath, safeName, sizeBytes: buffer.length };
}

export async function safeRemoveFile(filePath?: string): Promise<void> {
  if (!filePath) return;
  try {
    const resolved = path.resolve(filePath);
    if (!resolved.startsWith(path.resolve(serverConfig.tempDir))) return;
    await fs.rm(resolved, { force: true });
  } catch {
    // Best-effort cleanup
  }
}

export async function detectFfmpeg(): Promise<{ available: boolean; version?: string }> {
  if (cachedFfmpegInfo && Date.now() - cachedFfmpegInfo.checkedAt < 60_000) {
    return { available: cachedFfmpegInfo.available, version: cachedFfmpegInfo.version };
  }
  try {
    const { stdout } = await execFileAsync("ffmpeg", ["-version"], { timeout: 5000 });
    const firstLine = stdout.split("\n")[0]?.trim() || "ffmpeg";
    const match = /ffmpeg version\s+([^\s]+)/i.exec(firstLine);
    const version = match?.[1] ?? firstLine;
    cachedFfmpegInfo = { available: true, version, checkedAt: Date.now() };
    return { available: true, version };
  } catch {
    cachedFfmpegInfo = { available: false, checkedAt: Date.now() };
    return { available: false };
  }
}

export async function detectYtdlp(): Promise<boolean> {
  if (cachedYtdlpInfo && Date.now() - cachedYtdlpInfo.checkedAt < 60_000) {
    return cachedYtdlpInfo.available;
  }
  try {
    await execFileAsync("yt-dlp", ["--version"], { timeout: 5000 });
    cachedYtdlpInfo = { available: true, checkedAt: Date.now() };
    return true;
  } catch {
    cachedYtdlpInfo = { available: false, checkedAt: Date.now() };
    return false;
  }
}

export async function convertImageBuffer(
  inputBuffer: Buffer,
  targetFormat: "jpg" | "png" | "webp",
  maxWidth?: number
): Promise<{ buffer: Buffer; mimeType: string; ext: string }> {
  const ffmpeg = await detectFfmpeg();
  if (!ffmpeg.available) {
    throw new MediaflowError(
      "CONVERTER_UNAVAILABLE",
      "Server-side image conversion requires FFmpeg, which is not installed on this host.",
      { status: 503 }
    );
  }

  const inTmp = await writeTempFile(inputBuffer, "source-image");
  const outId = crypto.randomBytes(12).toString("hex");
  const dir = await ensureTempDir();
  const outPath = path.join(dir, `${outId}.${targetFormat}`);

  try {
    const args: string[] = ["-hide_banner", "-loglevel", "error", "-y", "-i", inTmp.filePath];
    if (maxWidth && Number.isFinite(maxWidth) && maxWidth >= 64 && maxWidth <= 4096) {
      args.push("-vf", `scale='min(${Math.round(maxWidth)},iw)':-2`);
    }
    if (targetFormat === "jpg") {
      args.push("-q:v", "2");
    } else if (targetFormat === "webp") {
      args.push("-q:v", "90");
    }
    args.push(outPath);

    await execFileAsync("ffmpeg", args, { timeout: 20_000 });
    const outBuffer = await fs.readFile(outPath);
    const mimeMap = {
      jpg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
    } as const;
    return { buffer: outBuffer, mimeType: mimeMap[targetFormat], ext: targetFormat };
  } catch {
    throw new MediaflowError(
      "CONVERSION_FAILED",
      "We couldn't convert this image to the selected format.",
      { status: 422, retryable: false }
    );
  } finally {
    await safeRemoveFile(inTmp.filePath);
    await safeRemoveFile(outPath);
  }
}

export async function probeMediaBuffer(
  buffer: Buffer,
  originalName: string,
  declaredMime: string
): Promise<UtilityFileReport> {
  const imageMeta = parseImageMeta(buffer);
  if (imageMeta) {
    return {
      fileName: sanitizeFilename(originalName),
      mimeType: imageMeta.mimeType,
      sizeBytes: buffer.length,
      kind: "image",
      width: imageMeta.width,
      height: imageMeta.height,
      container: imageMeta.format,
    };
  }

  const tmp = await writeTempFile(buffer, originalName);
  try {
    const { stdout } = await execFileAsync(
      "ffprobe",
      [
        "-v",
        "quiet",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        tmp.filePath,
      ],
      { timeout: 15_000 }
    );
    const parsed = JSON.parse(stdout) as {
      format?: { format_name?: string; duration?: string; bit_rate?: string };
      streams?: Array<{
        codec_type?: string;
        codec_name?: string;
        width?: number;
        height?: number;
        r_frame_rate?: string;
        sample_rate?: string;
        channels?: number;
      }>;
    };

    const videoStream = parsed.streams?.find((s) => s.codec_type === "video");
    const audioStream = parsed.streams?.find((s) => s.codec_type === "audio");
    let fps: number | undefined;
    if (videoStream?.r_frame_rate && videoStream.r_frame_rate.includes("/")) {
      const [num, den] = videoStream.r_frame_rate.split("/").map(Number);
      if (num > 0 && den > 0) fps = Math.round((num / den) * 100) / 100;
    }

    const kind = videoStream ? "video" : audioStream ? "audio" : "other";
    const durationNum = parsed.format?.duration
      ? Number.parseFloat(parsed.format.duration)
      : undefined;
    const bitrateNum = parsed.format?.bit_rate
      ? Number.parseInt(parsed.format.bit_rate, 10)
      : undefined;
    const sampleRateNum = audioStream?.sample_rate
      ? Number.parseInt(audioStream.sample_rate, 10)
      : undefined;

    return {
      fileName: sanitizeFilename(originalName),
      mimeType: declaredMime || "application/octet-stream",
      sizeBytes: buffer.length,
      kind,
      width: videoStream?.width,
      height: videoStream?.height,
      durationSeconds: Number.isFinite(durationNum) ? durationNum : undefined,
      codec: videoStream?.codec_name ?? audioStream?.codec_name,
      audioCodec: audioStream?.codec_name,
      bitrateBps: Number.isFinite(bitrateNum) ? bitrateNum : undefined,
      sampleRateHz: Number.isFinite(sampleRateNum) ? sampleRateNum : undefined,
      channels: audioStream?.channels,
      fps,
      container: parsed.format?.format_name?.split(",")[0]?.toUpperCase(),
    };
  } catch {
    return {
      fileName: sanitizeFilename(originalName),
      mimeType: declaredMime || "application/octet-stream",
      sizeBytes: buffer.length,
      kind: declaredMime.startsWith("audio/")
        ? "audio"
        : declaredMime.startsWith("video/")
        ? "video"
        : declaredMime.startsWith("image/")
        ? "image"
        : "other",
    };
  } finally {
    await safeRemoveFile(tmp.filePath);
  }
}

export async function convertAudioBuffer(
  inputBuffer: Buffer,
  originalName: string,
  targetFormat: "mp3" | "m4a" | "wav" | "ogg" | "flac",
  bitrateKbps: 128 | 192 | 256 | 320 = 192
): Promise<{ buffer: Buffer; mimeType: string; safeName: string }> {
  const ffmpeg = await detectFfmpeg();
  if (!ffmpeg.available) {
    throw new MediaflowError(
      "CONVERTER_UNAVAILABLE",
      "Audio conversion requires FFmpeg, which is not available on this server.",
      { status: 503 }
    );
  }

  const inTmp = await writeTempFile(inputBuffer, originalName);
  const outId = crypto.randomBytes(12).toString("hex");
  const dir = await ensureTempDir();
  const baseName = path.basename(sanitizeFilename(originalName), path.extname(originalName));
  const safeName = sanitizeFilename(`${baseName}.${targetFormat}`, targetFormat);
  const outPath = path.join(dir, `${outId}.${targetFormat}`);

  const args: string[] = [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-i",
    inTmp.filePath,
    "-vn", // strip any video track for audio-only export
  ];

  const mimeMap: Record<typeof targetFormat, string> = {
    mp3: "audio/mpeg",
    m4a: "audio/mp4",
    wav: "audio/wav",
    ogg: "audio/ogg",
    flac: "audio/flac",
  };

  if (targetFormat === "mp3") {
    args.push("-codec:a", "libmp3lame", "-b:a", `${bitrateKbps}k`);
  } else if (targetFormat === "m4a") {
    args.push("-codec:a", "aac", "-b:a", `${bitrateKbps}k`, "-movflags", "+faststart");
  } else if (targetFormat === "ogg") {
    args.push("-codec:a", "libvorbis", "-b:a", `${bitrateKbps}k`);
  } else if (targetFormat === "wav") {
    args.push("-codec:a", "pcm_s16le");
  } else if (targetFormat === "flac") {
    args.push("-codec:a", "flac");
  }

  args.push(outPath);

  try {
    await execFileAsync("ffmpeg", args, { timeout: 60_000 });
    const outBuffer = await fs.readFile(outPath);
    if (outBuffer.length === 0) {
      throw new Error("Empty output");
    }
    return { buffer: outBuffer, mimeType: mimeMap[targetFormat], safeName };
  } catch {
    throw new MediaflowError(
      "CONVERSION_FAILED",
      "We couldn't extract or convert audio from that file. Please ensure the file contains a valid audio stream.",
      { status: 422 }
    );
  } finally {
    await safeRemoveFile(inTmp.filePath);
    await safeRemoveFile(outPath);
  }
}
