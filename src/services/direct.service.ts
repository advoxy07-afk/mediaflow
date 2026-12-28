import path from "node:path";
import { fetchWithTimeout, sanitizeFilename } from "@/lib/security";
import {
  MediaflowError,
  type CapabilityInfo,
  type InspectedMedia,
  type MediaKind,
  type MediaOption,
} from "@/lib/types";
import type { ParsedPlatformUrl, PlatformAdapter } from "./adapters/adapter.types";

const DIRECT_EXT_TO_INFO: Record<string, { kind: MediaKind; format: string; mime: string }> = {
  mp4: { kind: "video", format: "MP4", mime: "video/mp4" },
  webm: { kind: "video", format: "WebM", mime: "video/webm" },
  mov: { kind: "video", format: "MOV", mime: "video/quicktime" },
  mp3: { kind: "audio", format: "MP3", mime: "audio/mpeg" },
  m4a: { kind: "audio", format: "M4A", mime: "audio/mp4" },
  wav: { kind: "audio", format: "WAV", mime: "audio/wav" },
  ogg: { kind: "audio", format: "OGG", mime: "audio/ogg" },
  flac: { kind: "audio", format: "FLAC", mime: "audio/flac" },
  jpg: { kind: "image", format: "JPG", mime: "image/jpeg" },
  jpeg: { kind: "image", format: "JPG", mime: "image/jpeg" },
  png: { kind: "image", format: "PNG", mime: "image/png" },
  webp: { kind: "image", format: "WebP", mime: "image/webp" },
  gif: { kind: "image", format: "GIF", mime: "image/gif" },
};

export function isDirectMediaPathname(pathname: string): boolean {
  const ext = path.extname(pathname).replace(/^\./, "").toLowerCase();
  return Boolean(ext && DIRECT_EXT_TO_INFO[ext]);
}

function resolveKindFromMime(mime: string, fallbackExt: string): {
  kind: MediaKind;
  format: string;
  mimeType: string;
} {
  const cleanMime = mime.split(";")[0]?.trim().toLowerCase() || "";
  if (cleanMime.startsWith("video/")) {
    return {
      kind: "video",
      format: (fallbackExt || cleanMime.slice(6)).toUpperCase(),
      mimeType: cleanMime,
    };
  }
  if (cleanMime.startsWith("audio/")) {
    return {
      kind: "audio",
      format: (fallbackExt || cleanMime.slice(6)).toUpperCase(),
      mimeType: cleanMime,
    };
  }
  if (cleanMime.startsWith("image/")) {
    return {
      kind: "image",
      format: (fallbackExt || cleanMime.slice(6)).toUpperCase(),
      mimeType: cleanMime === "image/jpg" ? "image/jpeg" : cleanMime,
    };
  }
  const fallback = DIRECT_EXT_TO_INFO[fallbackExt];
  if (fallback) {
    return { kind: fallback.kind, format: fallback.format, mimeType: fallback.mime };
  }
  throw new MediaflowError(
    "UNSUPPORTED_MEDIA_TYPE",
    "This URL does not point to a supported direct video, audio, or image file.",
    { status: 415 }
  );
}

export class DirectMediaService implements PlatformAdapter {
  readonly platform = "direct" as const;
  readonly displayName = "Direct Media Link";

  matches(): boolean {
    return false;
  }

  parseUrl(): ParsedPlatformUrl {
    throw new Error("Use validation.service.ts to parse URLs.");
  }

  async inspect(parsed: ParsedPlatformUrl): Promise<InspectedMedia> {
    const urlObj = new URL(parsed.normalizedUrl);
    const ext = path.extname(urlObj.pathname).replace(/^\./, "").toLowerCase();
    const rawName = path.basename(urlObj.pathname) || `media.${ext || "bin"}`;
    const fileName = sanitizeFilename(decodeURIComponent(rawName));

    let contentType = "";
    let sizeBytes: number | undefined;
    try {
      const head = await fetchWithTimeout(
        parsed.normalizedUrl,
        {
          method: "HEAD",
          headers: { "User-Agent": "MEDIAFLOW/1.0" },
        },
        8000,
        3
      );
      if (!head.ok && head.status !== 405) {
        throw new MediaflowError(
          "MEDIA_UNAVAILABLE",
          `The source server returned HTTP ${head.status} for this media link.`,
          { status: 404 }
        );
      }
      contentType = head.headers.get("content-type") || "";
      const len = Number.parseInt(head.headers.get("content-length") || "", 10);
      if (Number.isFinite(len) && len > 0) sizeBytes = len;
    } catch (err) {
      if (err instanceof MediaflowError) throw err;
      throw new MediaflowError(
        "FETCH_FAILED",
        "We couldn't reach that direct media link right now.",
        { status: 502, retryable: true }
      );
    }

    const resolved = resolveKindFromMime(contentType, ext);
    const options: MediaOption[] = [
      {
        id: "direct-original",
        label: `Original ${resolved.format} File`,
        qualityLabel: "Original",
        kind: resolved.kind,
        format: resolved.format,
        mimeType: resolved.mimeType,
        sizeBytes,
        hasVideo: resolved.kind === "video",
        hasAudio: resolved.kind === "audio" || resolved.kind === "video",
        sourceUrl: parsed.normalizedUrl,
        available: true,
        requiresServerProcessing: false,
        note: `Verified public ${resolved.mimeType} link from ${urlObj.hostname}`,
      },
      {
        id: "direct-metadata-json",
        label: "Link Metadata Report",
        qualityLabel: "Structured JSON",
        kind: "metadata",
        format: "JSON",
        mimeType: "application/json",
        available: true,
        requiresServerProcessing: true,
        note: "Verified URL, content type, and file size details",
      },
    ];

    return {
      platform: "direct",
      platformDisplayName: "Direct Link",
      contentType:
        resolved.kind === "video"
          ? "video"
          : resolved.kind === "audio"
          ? "post"
          : "post",
      normalizedUrl: parsed.normalizedUrl,
      originalUrl: parsed.originalUrl,
      title: fileName,
      authorName: urlObj.hostname,
      thumbnailUrl: resolved.kind === "image" ? parsed.normalizedUrl : undefined,
      source: "url_only",
      isCarousel: false,
      items: [],
      options,
      fetchedAt: new Date().toISOString(),
      cached: false,
    };
  }

  async getCapabilities(): Promise<CapabilityInfo> {
    return {
      platform: "direct",
      displayName: "Direct Media Links",
      status: "active",
      summary:
        "Inspects and saves public direct .mp4, .webm, .mov, .mp3, .m4a, .wav, .ogg, .flac, .jpg, .png, .webp, and .gif links with SSRF verification.",
      supportedContentTypes: ["Direct video files", "Direct audio files", "Direct image files"],
      availableFeatures: [
        "SSRF-safe HEAD metadata probe (Content-Type & size)",
        "Original quality file download",
        "Structured JSON link report",
        "Works completely free on Vercel & Docker",
      ],
      limitations: [
        "Private/authenticated URLs and internal network addresses are blocked.",
        "Large files (>4 MB) on serverless hosts download directly from the verified source host.",
      ],
      integrations: {
        oembed: false,
        officialApi: false,
        streamExtraction: false,
        localProcessing: true,
      },
    };
  }
}
