import os from "node:os";
import path from "node:path";

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return parsed;
}

export const serverConfig = {
  appVersion: "1.0.0",
  get youtubeApiKey(): string | undefined {
    const val = process.env.YOUTUBE_API_KEY?.trim();
    return val ? val : undefined;
  },
  get metaOembedToken(): string | undefined {
    const val = process.env.META_OEMBED_TOKEN?.trim();
    return val ? val : undefined;
  },
  get enableYtdlp(): boolean {
    return process.env.MEDIAFLOW_ENABLE_YTDLP === "true";
  },
  get rateLimitMax(): number {
    return parsePositiveInt(process.env.MEDIAFLOW_RATE_LIMIT_MAX, 30);
  },
  get rateLimitWindowMs(): number {
    return parsePositiveInt(process.env.MEDIAFLOW_RATE_LIMIT_WINDOW_MS, 60_000);
  },
  get maxUploadBytes(): number {
    return parsePositiveInt(process.env.MEDIAFLOW_MAX_UPLOAD_MB, 50) * 1024 * 1024;
  },
  get maxDownloadBytes(): number {
    return parsePositiveInt(process.env.MEDIAFLOW_MAX_DOWNLOAD_MB, 250) * 1024 * 1024;
  },
  get requestTimeoutMs(): number {
    return parsePositiveInt(process.env.MEDIAFLOW_REQUEST_TIMEOUT_MS, 15_000);
  },
  get tempTtlMs(): number {
    return parsePositiveInt(process.env.MEDIAFLOW_TEMP_TTL_MS, 15 * 60 * 1000);
  },
  get tempDir(): string {
    const custom = process.env.MEDIAFLOW_TEMP_DIR?.trim();
    return custom ? path.resolve(custom) : path.join(os.tmpdir(), "mediaflow-tmp");
  },
  allowedThumbnailHosts: new Set([
    "i.ytimg.com",
    "i1.ytimg.com",
    "i2.ytimg.com",
    "i3.ytimg.com",
    "i4.ytimg.com",
    "img.youtube.com",
    "yt3.ggpht.com",
  ]),
  allowedThumbnailHostSuffixes: [".cdninstagram.com", ".fbcdn.net"],
};
