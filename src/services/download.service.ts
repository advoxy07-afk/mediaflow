import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { serverConfig } from "@/lib/config";
import { fetchWithTimeout, isAllowedThumbnailHost, sanitizeFilename } from "@/lib/security";
import {
  MediaflowError,
  type InspectedMedia,
  type MediaOption,
  type ProcessJob,
} from "@/lib/types";
import {
  cleanupExpiredTempFiles,
  convertImageBuffer,
  detectYtdlp,
  ensureTempDir,
  safeRemoveFile,
  writeTempFile,
} from "./file.service";

const execFileAsync = promisify(execFile);

interface InternalJob extends ProcessJob {
  filePath?: string;
}

const jobStore = new Map<string, InternalJob>();

function pruneOldJobs(): void {
  const now = Date.now();
  for (const [id, job] of jobStore.entries()) {
    const expired =
      (job.expiresAt && job.expiresAt <= now) ||
      now - job.updatedAt > serverConfig.tempTtlMs * 2;
    if (expired) {
      void safeRemoveFile(job.filePath);
      jobStore.delete(id);
    }
  }
}

export function getJob(jobId: string): ProcessJob | null {
  pruneOldJobs();
  const job = jobStore.get(jobId);
  if (!job) return null;
  const { filePath: _omit, ...publicJob } = job;
  void _omit;
  return publicJob;
}

export function getJobFile(jobId: string): {
  filePath: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
} | null {
  pruneOldJobs();
  const job = jobStore.get(jobId);
  if (!job || job.status !== "ready" || !job.filePath || !job.fileName || !job.mimeType) {
    return null;
  }
  return {
    filePath: job.filePath,
    fileName: job.fileName,
    mimeType: job.mimeType,
    sizeBytes: job.sizeBytes ?? 0,
  };
}

function updateJob(jobId: string, patch: Partial<InternalJob>): InternalJob | undefined {
  const existing = jobStore.get(jobId);
  if (!existing) return undefined;
  const updated: InternalJob = {
    ...existing,
    ...patch,
    updatedAt: Date.now(),
  };
  jobStore.set(jobId, updated);
  return updated;
}

async function runRealJob(
  jobId: string,
  inspected: InspectedMedia,
  option: MediaOption,
  targetFormat?: string
): Promise<void> {
  try {
    void cleanupExpiredTempFiles();

    const baseTitle = sanitizeFilename(inspected.title || `${inspected.platform}-media`);

    // 1. Structured JSON metadata export
    if (option.kind === "metadata") {
      updateJob(jobId, {
        status: "processing",
        progress: 45,
        stageLabel: "Serializing verified metadata",
      });
      const payload = JSON.stringify(
        {
          exportedBy: "MEDIAFLOW",
          exportedAt: new Date().toISOString(),
          platform: inspected.platform,
          contentType: inspected.contentType,
          normalizedUrl: inspected.normalizedUrl,
          mediaId: inspected.mediaId,
          title: inspected.title,
          authorName: inspected.authorName,
          authorUrl: inspected.authorUrl,
          publishedAt: inspected.publishedAt,
          durationSeconds: inspected.durationSeconds,
          sourceResolution: inspected.sourceResolution,
          description: inspected.description,
          source: inspected.source,
          availableThumbnails: inspected.options
            .filter((o) => o.kind === "image")
            .map((o) => ({
              label: o.label,
              resolution: o.resolution,
              format: o.format,
              sizeBytes: o.sizeBytes,
            })),
        },
        null,
        2
      );
      const buffer = Buffer.from(payload, "utf-8");
      const saved = await writeTempFile(buffer, `${baseTitle}-metadata`, "json");
      updateJob(jobId, {
        status: "ready",
        progress: 100,
        stageLabel: "Ready",
        filePath: saved.filePath,
        fileName: saved.safeName,
        mimeType: "application/json; charset=utf-8",
        sizeBytes: saved.sizeBytes,
        downloadUrl: `/api/media/file/${jobId}`,
        expiresAt: Date.now() + serverConfig.tempTtlMs,
      });
      return;
    }

    // 2. Thumbnail / image export (with optional real FFmpeg format conversion)
    if (option.kind === "image" && option.sourceUrl) {
      updateJob(jobId, {
        status: "fetching",
        progress: 25,
        stageLabel: "Downloading source artwork",
      });
      const parsedThumb = new URL(option.sourceUrl);
      if (!isAllowedThumbnailHost(parsedThumb.hostname)) {
        throw new MediaflowError(
          "BLOCKED_HOST",
          "The thumbnail host is not in MEDIAFLOW's allowlist.",
          { status: 403 }
        );
      }

      const res = await fetchWithTimeout(option.sourceUrl, {
        headers: { "User-Agent": "MEDIAFLOW/1.0" },
      });
      if (!res.ok) {
        throw new MediaflowError(
          "FETCH_FAILED",
          "Could not retrieve the source image from the platform CDN.",
          { status: 502, retryable: true }
        );
      }

      const sourceBuffer = Buffer.from(await res.arrayBuffer());
      const desiredExt = (targetFormat || option.format).toLowerCase();
      const normalizedDesired = desiredExt === "jpeg" ? "jpg" : desiredExt;

      let outBuffer: Buffer = sourceBuffer;
      let outMime = option.mimeType || "image/jpeg";
      let outExt = "jpg";

      if (normalizedDesired === "png" || normalizedDesired === "webp") {
        updateJob(jobId, {
          status: "processing",
          progress: 65,
          stageLabel: `Converting image to ${normalizedDesired.toUpperCase()} via FFmpeg`,
        });
        const converted = await convertImageBuffer(sourceBuffer, normalizedDesired);
        outBuffer = converted.buffer;
        outMime = converted.mimeType;
        outExt = converted.ext;
      }

      const suffix = option.width && option.height ? `${option.width}x${option.height}` : "artwork";
      const saved = await writeTempFile(outBuffer, `${baseTitle}-${suffix}`, outExt);
      updateJob(jobId, {
        status: "ready",
        progress: 100,
        stageLabel: "Ready",
        filePath: saved.filePath,
        fileName: saved.safeName,
        mimeType: outMime,
        sizeBytes: saved.sizeBytes,
        downloadUrl: `/api/media/file/${jobId}`,
        expiresAt: Date.now() + serverConfig.tempTtlMs,
      });
      return;
    }

    // 3. Authorized yt-dlp stream export (only when explicitly enabled & installed)
    if (
      (option.kind === "video" || option.kind === "audio") &&
      option.id.startsWith("yt-fmt-")
    ) {
      if (!serverConfig.enableYtdlp || !(await detectYtdlp())) {
        throw new MediaflowError(
          "STREAM_EXPORT_DISABLED",
          "Direct stream extraction is not enabled on this server.",
          { status: 403 }
        );
      }

      const isMp3 = option.id.endsWith("-mp3");
      const formatIdRaw = option.id
        .replace(/^yt-fmt-/, "")
        .replace(/-(?:audio|mp3)$/, "");
      if (!/^[a-zA-Z0-9_-]{1,24}$/.test(formatIdRaw)) {
        throw new MediaflowError("INVALID_FORMAT", "Invalid format identifier.", {
          status: 400,
        });
      }

      updateJob(jobId, {
        status: "processing",
        progress: 40,
        stageLabel:
          option.kind === "audio"
            ? `Extracting ${isMp3 ? "MP3" : "M4A"} audio stream`
            : "Exporting authorized media stream",
      });

      const dir = await ensureTempDir();
      const id = crypto.randomBytes(10).toString("hex");
      const outExt = option.kind === "audio" ? (isMp3 ? "mp3" : "m4a") : "mp4";
      const outTemplate = path.join(dir, `${id}.%(ext)s`);
      const selector =
        option.kind === "video" && !option.hasAudio
          ? `${formatIdRaw}+bestaudio/best`
          : formatIdRaw;

      const maxBytesMb = Math.max(10, Math.round(serverConfig.maxDownloadBytes / (1024 * 1024)));
      const ytdlpArgs = [
        "--no-playlist",
        "--no-warnings",
        "--max-filesize",
        `${maxBytesMb}M`,
        "-f",
        selector,
        ...(option.kind === "audio"
          ? ["-x", "--audio-format", outExt, ...(isMp3 ? ["--audio-quality", "192K"] : [])]
          : ["--merge-output-format", outExt]),
        "-o",
        outTemplate,
        inspected.normalizedUrl,
      ];

      try {
        await execFileAsync("yt-dlp", ytdlpArgs, {
          timeout: 120_000,
          maxBuffer: 4 * 1024 * 1024,
        });
      } catch (ytErr) {
        const stderr =
          typeof ytErr === "object" && ytErr !== null && "stderr" in ytErr
            ? String((ytErr as { stderr?: unknown }).stderr ?? "")
            : "";
        const lower = stderr.toLowerCase();
        if (lower.includes("sign in to confirm") || lower.includes("not a bot")) {
          throw new MediaflowError(
            "YOUTUBE_BOT_CHECK",
            "YouTube blocked this server's IP address with a bot check. Try from a residential IP or YouTube Studio.",
            { status: 403 }
          );
        }
        if (lower.includes("larger than max-filesize")) {
          throw new MediaflowError(
            "FILE_TOO_LARGE",
            `This media exceeds the server limit of ${maxBytesMb} MB. Choose a lower resolution.`,
            { status: 413 }
          );
        }
        throw ytErr;
      }

      const files = await fs.readdir(dir);
      const created = files.find((f) => f.startsWith(`${id}.`));
      if (!created) {
        throw new MediaflowError(
          "EXPORT_FAILED",
          "The media stream could not be saved (it may exceed the server file-size limit or be restricted).",
          { status: 500 }
        );
      }

      const finalPath = path.join(dir, created);
      const stat = await fs.stat(finalPath);
      const actualExt = path.extname(created).replace(/^\./, "").toLowerCase() || outExt;
      const safeName = sanitizeFilename(`${baseTitle}-${option.qualityLabel}`, actualExt);

      const mimeType =
        actualExt === "mp3"
          ? "audio/mpeg"
          : actualExt === "m4a"
          ? "audio/mp4"
          : actualExt === "webm"
          ? option.kind === "audio"
            ? "audio/webm"
            : "video/webm"
          : "video/mp4";

      updateJob(jobId, {
        status: "ready",
        progress: 100,
        stageLabel: "Ready",
        filePath: finalPath,
        fileName: safeName,
        mimeType,
        sizeBytes: stat.size,
        downloadUrl: `/api/media/file/${jobId}`,
        expiresAt: Date.now() + serverConfig.tempTtlMs,
      });
      return;
    }

    throw new MediaflowError(
      "UNSUPPORTED_OPTION",
      "The selected export option is not supported on this server.",
      { status: 400 }
    );
  } catch (err) {
    const message =
      err instanceof MediaflowError
        ? err.message
        : "Processing failed. Please retry or choose a different format.";
    const code = err instanceof MediaflowError ? err.code : "PROCESSING_ERROR";
    updateJob(jobId, {
      status: "error",
      progress: 0,
      stageLabel: "Failed",
      error: message,
      errorCode: code,
    });
  }
}

export async function createProcessJob(
  inspected: InspectedMedia,
  optionId: string,
  targetFormat?: string
): Promise<ProcessJob> {
  pruneOldJobs();
  const option = inspected.options.find((o) => o.id === optionId && o.available);
  if (!option) {
    throw new MediaflowError(
      "OPTION_NOT_FOUND",
      "The selected format or quality is not available for this media item.",
      { status: 404 }
    );
  }

  const jobId = crypto.randomBytes(16).toString("hex");
  const now = Date.now();

  // Direct public media URLs download straight from the verified origin (bypasses Vercel 4.5 MB cap)
  if (option.id === "direct-original" && option.sourceUrl) {
    return {
      jobId,
      status: "ready",
      progress: 100,
      stageLabel: "Ready",
      platform: inspected.platform,
      sourceUrl: inspected.normalizedUrl,
      optionId: option.id,
      fileName: sanitizeFilename(inspected.title || "mediaflow-file"),
      mimeType: option.mimeType,
      sizeBytes: option.sizeBytes,
      downloadUrl: option.sourceUrl,
      createdAt: now,
      updatedAt: now,
    };
  }

  // Stateless exports for images and JSON metadata so downloads never depend on shared
  // in-memory Maps or /tmp across serverless instances (e.g., Vercel).
  if (option.kind === "metadata" || option.kind === "image") {
    const baseTitle = sanitizeFilename(inspected.title || `${inspected.platform}-media`);
    const desiredExt = (targetFormat || option.format).toLowerCase();
    const outExt =
      option.kind === "metadata"
        ? "json"
        : desiredExt === "png" || desiredExt === "webp"
        ? desiredExt
        : "jpg";
    const suffix =
      option.kind === "metadata"
        ? "metadata"
        : option.width && option.height
        ? `${option.width}x${option.height}`
        : "artwork";
    const fileName = sanitizeFilename(`${baseTitle}-${suffix}`, outExt);
    const params = new URLSearchParams({
      url: inspected.normalizedUrl,
      optionId: option.id,
    });
    if (targetFormat) params.set("targetFormat", targetFormat);

    return {
      jobId,
      status: "ready",
      progress: 100,
      stageLabel: "Ready",
      platform: inspected.platform,
      sourceUrl: inspected.normalizedUrl,
      optionId: option.id,
      fileName,
      mimeType:
        option.kind === "metadata"
          ? "application/json; charset=utf-8"
          : outExt === "png"
          ? "image/png"
          : outExt === "webp"
          ? "image/webp"
          : option.mimeType || "image/jpeg",
      sizeBytes: option.sizeBytes,
      downloadUrl: `/api/media/download?${params.toString()}`,
      createdAt: now,
      updatedAt: now,
    };
  }

  const job: InternalJob = {
    jobId,
    status: "validating",
    progress: 10,
    stageLabel: "Preparing export",
    platform: inspected.platform,
    sourceUrl: inspected.normalizedUrl,
    optionId: option.id,
    createdAt: now,
    updatedAt: now,
  };
  jobStore.set(jobId, job);

  void runRealJob(jobId, inspected, option, targetFormat);

  const finalJob = getJob(jobId);
  if (!finalJob) {
    throw new MediaflowError("JOB_MISSING", "Unable to initialize export job.", {
      status: 500,
    });
  }
  return finalJob;
}
