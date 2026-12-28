"use client";

import type { FFmpeg } from "@ffmpeg/ffmpeg";
import type { UtilityFileReport } from "./types";

const CORE_VERSION = "0.12.6";
const CORE_CDNS = [
  `https://unpkg.com/@ffmpeg/core@${CORE_VERSION}/dist/umd`,
  `https://cdn.jsdelivr.net/npm/@ffmpeg/core@${CORE_VERSION}/dist/umd`,
];

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoadingPromise: Promise<FFmpeg> | null = null;

function stripExtension(name: string): string {
  const idx = name.lastIndexOf(".");
  return idx > 0 ? name.slice(0, idx) : name;
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(objUrl), 10_000);
}

/**
 * Instant, zero-upload image conversion using browser Canvas API.
 * Works on Vercel free tier with zero server limits or binary downloads.
 */
export async function convertImageInBrowser(
  source: File | Blob,
  sourceName: string,
  targetFormat: "jpg" | "png" | "webp",
  options?: { maxWidth?: number; quality?: number }
): Promise<{ blob: Blob; fileName: string; width: number; height: number }> {
  const bitmapUrl = URL.createObjectURL(source);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode this image file in the browser."));
      el.src = bitmapUrl;
    });

    const natW = img.naturalWidth;
    const natH = img.naturalHeight;
    let outW = natW;
    let outH = natH;

    if (
      options?.maxWidth &&
      Number.isFinite(options.maxWidth) &&
      options.maxWidth >= 64 &&
      options.maxWidth < natW
    ) {
      outW = Math.round(options.maxWidth);
      outH = Math.max(1, Math.round((natH / natW) * outW));
    }

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context is unavailable.");

    // Paint clean white backing when converting transparent PNG/WebP to JPG
    if (targetFormat === "jpg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, outW, outH);
    }
    ctx.drawImage(img, 0, 0, outW, outH);

    const mimeMap = {
      jpg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
    } as const;
    const quality = targetFormat === "png" ? undefined : options?.quality ?? 0.9;

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Image encoding failed."))),
        mimeMap[targetFormat],
        quality
      );
    });

    const fileName = `${stripExtension(sourceName)}.${targetFormat}`;
    return { blob, fileName, width: outW, height: outH };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

/**
 * Instant, zero-upload media inspector using native browser media elements.
 * Handles files of any size locally without hitting serverless upload caps.
 */
export async function inspectMediaInBrowser(file: File): Promise<UtilityFileReport> {
  const base: UtilityFileReport = {
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    sizeBytes: file.size,
    kind: file.type.startsWith("image/")
      ? "image"
      : file.type.startsWith("video/")
      ? "video"
      : file.type.startsWith("audio/")
      ? "audio"
      : "other",
  };

  const ext = file.name.includes(".") ? file.name.split(".").pop()?.toUpperCase() : undefined;
  if (ext) base.container = ext;

  const url = URL.createObjectURL(file);
  try {
    if (base.kind === "image") {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("image"));
        el.src = url;
      });
      return {
        ...base,
        width: img.naturalWidth,
        height: img.naturalHeight,
      };
    }

    if (base.kind === "video") {
      const video = await new Promise<HTMLVideoElement>((resolve, reject) => {
        const el = document.createElement("video");
        el.preload = "metadata";
        el.onloadedmetadata = () => resolve(el);
        el.onerror = () => reject(new Error("video"));
        el.src = url;
      });
      return {
        ...base,
        width: video.videoWidth || undefined,
        height: video.videoHeight || undefined,
        durationSeconds: Number.isFinite(video.duration) ? video.duration : undefined,
        bitrateBps:
          Number.isFinite(video.duration) && video.duration > 0
            ? Math.round((file.size * 8) / video.duration)
            : undefined,
      };
    }

    if (base.kind === "audio") {
      const audio = await new Promise<HTMLAudioElement>((resolve, reject) => {
        const el = document.createElement("audio");
        el.preload = "metadata";
        el.onloadedmetadata = () => resolve(el);
        el.onerror = () => reject(new Error("audio"));
        el.src = url;
      });
      return {
        ...base,
        durationSeconds: Number.isFinite(audio.duration) ? audio.duration : undefined,
        bitrateBps:
          Number.isFinite(audio.duration) && audio.duration > 0
            ? Math.round((file.size * 8) / audio.duration)
            : undefined,
      };
    }
  } catch {
    // Return best-effort report when browser cannot natively decode container
  } finally {
    URL.revokeObjectURL(url);
  }

  return base;
}

/**
 * Grabs a full-resolution frame from a local video file directly in the browser.
 */
export async function captureVideoFrameInBrowser(
  file: File,
  timeSeconds: number,
  targetFormat: "png" | "jpg" | "webp" = "png"
): Promise<{ blob: Blob; fileName: string; width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;
    video.src = url;

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("Could not read this video file in the browser."));
    });

    const clamped = Math.max(0, Math.min(timeSeconds, Math.max(0, (video.duration || 0) - 0.05)));
    video.currentTime = clamped;

    await new Promise<void>((resolve, reject) => {
      const onSeeked = () => {
        cleanup();
        resolve();
      };
      const onErr = () => {
        cleanup();
        reject(new Error("Could not seek to the requested timestamp."));
      };
      const cleanup = () => {
        video.removeEventListener("seeked", onSeeked);
        video.removeEventListener("error", onErr);
      };
      video.addEventListener("seeked", onSeeked);
      video.addEventListener("error", onErr);
    });

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable.");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const mimeMap = {
      png: "image/png",
      jpg: "image/jpeg",
      webp: "image/webp",
    } as const;
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Failed to encode video frame."))),
        mimeMap[targetFormat],
        targetFormat === "png" ? undefined : 0.92
      );
    });

    const stamp = `${Math.floor(clamped)}s`;
    return {
      blob,
      fileName: `${stripExtension(file.name)}-frame-${stamp}.${targetFormat}`,
      width: canvas.width,
      height: canvas.height,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function loadBrowserFfmpeg(onStage?: (label: string) => void): Promise<FFmpeg> {
  if (ffmpegInstance) return ffmpegInstance;
  if (ffmpegLoadingPromise) return ffmpegLoadingPromise;

  ffmpegLoadingPromise = (async () => {
    onStage?.("Loading local FFmpeg engine (first run only)…");
    const [{ FFmpeg }, { toBlobURL }] = await Promise.all([
      import("@ffmpeg/ffmpeg"),
      import("@ffmpeg/util"),
    ]);

    let lastErr: unknown;
    for (const baseURL of CORE_CDNS) {
      try {
        const instance = new FFmpeg();
        const coreURL = await toBlobURL(`${baseURL}/ffmpeg-core.js`, "text/javascript");
        const wasmURL = await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, "application/wasm");
        await instance.load({ coreURL, wasmURL });
        ffmpegInstance = instance;
        return instance;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr instanceof Error
      ? lastErr
      : new Error("Could not load the in-browser FFmpeg engine.");
  })();

  try {
    return await ffmpegLoadingPromise;
  } catch (err) {
    ffmpegLoadingPromise = null;
    throw err;
  }
}

/**
 * Real client-side audio extraction & conversion via single-threaded ffmpeg.wasm.
 * Runs 100% locally in the user's browser — zero server cost, zero upload limit.
 */
export async function convertAudioInBrowser(
  file: File,
  targetFormat: "mp3" | "m4a" | "wav" | "ogg" | "flac",
  bitrateKbps: 128 | 192 | 256 | 320,
  callbacks?: {
    onStage?: (label: string) => void;
    onProgress?: (percent: number) => void;
  }
): Promise<{ blob: Blob; fileName: string; mimeType: string }> {
  const ffmpeg = await loadBrowserFfmpeg(callbacks?.onStage);
  const { fetchFile } = await import("@ffmpeg/util");

  const inExt = file.name.includes(".") ? file.name.split(".").pop()?.toLowerCase() || "bin" : "bin";
  const inName = `input.${inExt.replace(/[^a-z0-9]/g, "") || "bin"}`;
  const outName = `output.${targetFormat}`;

  const progressHandler = ({ progress }: { progress: number }) => {
    if (Number.isFinite(progress)) {
      callbacks?.onProgress?.(Math.min(99, Math.max(1, Math.round(progress * 100))));
    }
  };
  ffmpeg.on("progress", progressHandler);

  try {
    callbacks?.onStage?.(`Reading ${file.name} locally…`);
    await ffmpeg.writeFile(inName, await fetchFile(file));

    callbacks?.onStage?.(`Converting to ${targetFormat.toUpperCase()} in your browser…`);
    const args: string[] = ["-i", inName, "-vn"];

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
      args.push("-codec:a", "aac", "-b:a", `${bitrateKbps}k`);
    } else if (targetFormat === "ogg") {
      args.push("-codec:a", "libvorbis", "-b:a", `${bitrateKbps}k`);
    } else if (targetFormat === "wav") {
      args.push("-codec:a", "pcm_s16le");
    } else if (targetFormat === "flac") {
      args.push("-codec:a", "flac");
    }
    args.push(outName);

    const exitCode = await ffmpeg.exec(args);
    if (exitCode !== 0) {
      throw new Error("Conversion failed. Please verify the file contains a valid audio track.");
    }

    const data = await ffmpeg.readFile(outName);
    const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(String(data));
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy], { type: mimeMap[targetFormat] });
    callbacks?.onProgress?.(100);
    return {
      blob,
      fileName: `${stripExtension(file.name)}.${targetFormat}`,
      mimeType: mimeMap[targetFormat],
    };
  } finally {
    ffmpeg.off("progress", progressHandler);
    await ffmpeg.deleteFile(inName).catch(() => undefined);
    await ffmpeg.deleteFile(outName).catch(() => undefined);
  }
}
