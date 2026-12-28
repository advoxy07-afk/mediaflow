import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { serverConfig } from "@/lib/config";
import { parseIso8601Duration } from "@/lib/format";
import { parseImageMeta } from "@/lib/image-meta";
import { fetchWithTimeout } from "@/lib/security";
import {
  MediaflowError,
  type CapabilityInfo,
  type InspectedMedia,
  type MediaOption,
} from "@/lib/types";
import type { ParsedPlatformUrl, PlatformAdapter } from "./adapters/adapter.types";
import { detectFfmpeg, detectYtdlp } from "./file.service";

const execFileAsync = promisify(execFile);

const THUMBNAIL_VARIANTS = [
  { key: "maxres", file: "maxresdefault.jpg", label: "Maximum Resolution", quality: "Max HD" },
  { key: "sd", file: "sddefault.jpg", label: "Standard Definition", quality: "SD" },
  { key: "hq", file: "hqdefault.jpg", label: "High Quality", quality: "HQ" },
  { key: "mq", file: "mqdefault.jpg", label: "Medium Quality", quality: "MQ" },
] as const;

interface YouTubeOembedResponse {
  title?: string;
  author_name?: string;
  author_url?: string;
  thumbnail_url?: string;
  thumbnail_width?: number;
  thumbnail_height?: number;
  width?: number;
  height?: number;
}

interface YouTubeDataApiResponse {
  items?: Array<{
    snippet?: {
      title?: string;
      description?: string;
      channelTitle?: string;
      channelId?: string;
      publishedAt?: string;
      thumbnails?: Record<string, { url?: string; width?: number; height?: number }>;
    };
    contentDetails?: {
      duration?: string;
      definition?: string;
    };
  }>;
}

interface YtdlpFormat {
  format_id?: string;
  ext?: string;
  vcodec?: string;
  acodec?: string;
  height?: number;
  width?: number;
  filesize?: number;
  filesize_approx?: number;
  tbr?: number;
  abr?: number;
  format_note?: string;
}

interface YtdlpInfo {
  title?: string;
  uploader?: string;
  uploader_url?: string;
  description?: string;
  duration?: number;
  thumbnail?: string;
  formats?: YtdlpFormat[];
}

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "www.youtu.be",
]);

async function probeThumbnailVariant(
  videoId: string,
  variant: (typeof THUMBNAIL_VARIANTS)[number]
): Promise<MediaOption | null> {
  const url = `https://i.ytimg.com/vi/${videoId}/${variant.file}`;
  try {
    const res = await fetchWithTimeout(
      url,
      {
        method: "GET",
        headers: {
          "User-Agent": "MEDIAFLOW/1.0",
          Range: "bytes=0-65535",
        },
      },
      6000,
      1
    );
    if (!res.ok) return null;

    const contentRange = res.headers.get("content-range");
    const contentLengthHeader = res.headers.get("content-length");
    let sizeBytes: number | undefined;
    if (contentRange && contentRange.includes("/")) {
      const total = Number.parseInt(contentRange.split("/")[1] ?? "", 10);
      if (Number.isFinite(total) && total > 0) sizeBytes = total;
    } else if (contentLengthHeader) {
      const parsedLen = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(parsedLen) && parsedLen > 0) sizeBytes = parsedLen;
    }

    const buf = Buffer.from(await res.arrayBuffer());
    const meta = parseImageMeta(buf);
    if (!meta || meta.width <= 120) {
      // YouTube returns a 120x90 gray placeholder for missing variants
      return null;
    }

    return {
      id: `yt-thumb-${variant.key}`,
      label: `Thumbnail — ${variant.label}`,
      qualityLabel: `${meta.width}×${meta.height}`,
      kind: "image",
      format: "JPG",
      mimeType: meta.mimeType,
      resolution: `${meta.width}×${meta.height}`,
      width: meta.width,
      height: meta.height,
      sizeBytes,
      hasVideo: false,
      hasAudio: false,
      sourceUrl: url,
      available: true,
      requiresServerProcessing: false,
      note: `Verified ${meta.format} artwork directly from YouTube CDN`,
    };
  } catch {
    return null;
  }
}

async function fetchOembed(normalizedUrl: string): Promise<YouTubeOembedResponse | null> {
  const endpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(
    normalizedUrl
  )}&format=json`;
  const res = await fetchWithTimeout(endpoint, {
    headers: { "User-Agent": "MEDIAFLOW/1.0" },
  });

  if (res.status === 401 || res.status === 403) {
    throw new MediaflowError(
      "RESTRICTED_MEDIA",
      "This YouTube video is private, age-restricted, or disables embedding and cannot be accessed.",
      { status: 403 }
    );
  }
  if (res.status === 404) {
    throw new MediaflowError(
      "MEDIA_NOT_FOUND",
      "We couldn't find a public YouTube video at that link. It may have been removed or set to private.",
      { status: 404 }
    );
  }
  if (!res.ok) return null;

  return (await res.json()) as YouTubeOembedResponse;
}

async function fetchDataApi(videoId: string): Promise<YouTubeDataApiResponse["items"]> {
  const key = serverConfig.youtubeApiKey;
  if (!key) return undefined;
  const endpoint = `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=${encodeURIComponent(
    videoId
  )}&key=${encodeURIComponent(key)}`;
  try {
    const res = await fetchWithTimeout(endpoint, {
      headers: { "User-Agent": "MEDIAFLOW/1.0" },
    });
    if (!res.ok) return undefined;
    const json = (await res.json()) as YouTubeDataApiResponse;
    return json.items;
  } catch {
    return undefined;
  }
}

async function inspectWithYtdlp(normalizedUrl: string): Promise<{
  info?: YtdlpInfo;
  streamOptions: MediaOption[];
  errorReason?: "bot_check" | "unavailable" | "failed";
} | null> {
  if (!serverConfig.enableYtdlp) return null;
  const installed = await detectYtdlp();
  if (!installed) return null;

  try {
    // Safe invocation with fixed flags; never uses cookies, DRM bypass, or shell interpolation.
    const { stdout } = await execFileAsync(
      "yt-dlp",
      ["--dump-single-json", "--no-playlist", "--no-warnings", "--skip-download", normalizedUrl],
      { timeout: 25_000, maxBuffer: 8 * 1024 * 1024 }
    );
    const info = JSON.parse(stdout) as YtdlpInfo;
    const streamOptions: MediaOption[] = [];
    const seen = new Set<string>();

    const videoFormats = (info.formats ?? [])
      .filter((f) => f.format_id && f.vcodec && f.vcodec !== "none" && f.height && f.height >= 144)
      .sort((a, b) => (b.height ?? 0) - (a.height ?? 0));

    for (const f of videoFormats) {
      const ext = (f.ext ?? "mp4").toLowerCase();
      if (ext !== "mp4" && ext !== "webm") continue;
      const height = f.height!;
      const hasAudio = Boolean(f.acodec && f.acodec !== "none");
      const key = `${height}-${ext}-${hasAudio ? "av" : "v"}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const qName =
        height >= 2160
          ? "2160p 4K"
          : height >= 1440
          ? "1440p 2K"
          : height >= 1080
          ? "1080p Full HD"
          : height >= 720
          ? "720p HD"
          : `${height}p`;

      streamOptions.push({
        id: `yt-fmt-${f.format_id}`,
        label: qName,
        qualityLabel: qName,
        kind: "video",
        format: ext.toUpperCase(),
        mimeType: ext === "webm" ? "video/webm" : "video/mp4",
        resolution: f.width ? `${f.width}×${height}` : `${height}p`,
        width: f.width,
        height,
        sizeBytes: f.filesize ?? f.filesize_approx,
        hasVideo: true,
        hasAudio,
        available: true,
        requiresServerProcessing: true,
        note: hasAudio ? "Video + audio" : "Video stream (merged with audio on export)",
      });
      if (streamOptions.length >= 10) break;
    }

    const bestAudio = (info.formats ?? [])
      .filter((f) => f.format_id && (!f.vcodec || f.vcodec === "none") && f.acodec && f.acodec !== "none")
      .sort((a, b) => (b.abr ?? b.tbr ?? 0) - (a.abr ?? a.tbr ?? 0))[0];

    if (bestAudio?.format_id) {
      streamOptions.push({
        id: `yt-fmt-${bestAudio.format_id}-audio`,
        label: "Audio Only (M4A)",
        qualityLabel: bestAudio.abr ? `${Math.round(bestAudio.abr)} kbps` : "Original Audio",
        kind: "audio",
        format: "M4A",
        mimeType: "audio/mp4",
        bitrateKbps: bestAudio.abr ? Math.round(bestAudio.abr) : undefined,
        sizeBytes: bestAudio.filesize ?? bestAudio.filesize_approx,
        hasVideo: false,
        hasAudio: true,
        available: true,
        requiresServerProcessing: true,
        note: "Original audio track (user-authorized export)",
      });
      streamOptions.push({
        id: `yt-fmt-${bestAudio.format_id}-mp3`,
        label: "Audio Only (MP3)",
        qualityLabel: "192 kbps MP3",
        kind: "audio",
        format: "MP3",
        mimeType: "audio/mpeg",
        bitrateKbps: 192,
        hasVideo: false,
        hasAudio: true,
        available: true,
        requiresServerProcessing: true,
        note: "Converted to MP3 via FFmpeg",
      });
    }

    return { info, streamOptions };
  } catch (err) {
    const stderr =
      typeof err === "object" && err !== null && "stderr" in err
        ? String((err as { stderr?: unknown }).stderr ?? "")
        : "";
    const msg = err instanceof Error ? err.message : "";
    const combined = `${stderr} ${msg}`.toLowerCase();
    if (
      combined.includes("sign in to confirm") ||
      combined.includes("not a bot") ||
      combined.includes("http error 429") ||
      combined.includes("http error 403")
    ) {
      return { streamOptions: [], errorReason: "bot_check" };
    }
    if (combined.includes("private") || combined.includes("unavailable") || combined.includes("age")) {
      return { streamOptions: [], errorReason: "unavailable" };
    }
    return { streamOptions: [], errorReason: "failed" };
  }
}

export class YouTubeService implements PlatformAdapter {
  readonly platform = "youtube" as const;
  readonly displayName = "YouTube";

  matches(hostname: string): boolean {
    return YOUTUBE_HOSTS.has(hostname.toLowerCase());
  }

  parseUrl(): ParsedPlatformUrl {
    throw new Error("Use validation.service.ts to parse platform URLs.");
  }

  async inspect(parsed: ParsedPlatformUrl): Promise<InspectedMedia> {
    const videoId = parsed.mediaId;
    if (!videoId) {
      throw new MediaflowError(
        "INVALID_YOUTUBE_URL",
        "We couldn't extract a YouTube video ID from this URL.",
        { status: 400 }
      );
    }

    const [oembed, dataApiItems, ytdlpResult, ffmpegInfo, probedThumbs] = await Promise.all([
      fetchOembed(parsed.normalizedUrl),
      fetchDataApi(videoId),
      inspectWithYtdlp(parsed.normalizedUrl),
      detectFfmpeg(),
      Promise.all(THUMBNAIL_VARIANTS.map((v) => probeThumbnailVariant(videoId, v))),
    ]);

    const apiItem = dataApiItems?.[0];
    const verifiedThumbs = probedThumbs.filter((t): t is MediaOption => t !== null);

    if (!oembed && !apiItem && !ytdlpResult && verifiedThumbs.length === 0) {
      throw new MediaflowError(
        "MEDIA_UNAVAILABLE",
        "We couldn't retrieve public details for this YouTube video. It may be private, removed, or restricted.",
        { status: 404 }
      );
    }

    const title =
      apiItem?.snippet?.title ||
      ytdlpResult?.info?.title ||
      oembed?.title ||
      `YouTube Video (${videoId})`;
    const authorName =
      apiItem?.snippet?.channelTitle || ytdlpResult?.info?.uploader || oembed?.author_name;
    const authorUrl =
      (apiItem?.snippet?.channelId
        ? `https://www.youtube.com/channel/${apiItem.snippet.channelId}`
        : undefined) ||
      ytdlpResult?.info?.uploader_url ||
      oembed?.author_url;
    const description = apiItem?.snippet?.description || ytdlpResult?.info?.description;
    const durationSeconds =
      parseIso8601Duration(apiItem?.contentDetails?.duration) ?? ytdlpResult?.info?.duration;
    const primaryThumb = verifiedThumbs[0]?.sourceUrl || oembed?.thumbnail_url;
    const maxThumb = verifiedThumbs[0];

    const options: MediaOption[] = [];

    // Real stream options only when opt-in yt-dlp genuinely discovered them
    if (ytdlpResult && ytdlpResult.streamOptions.length > 0) {
      options.push(...ytdlpResult.streamOptions);
    }

    // Verified thumbnail exports
    options.push(...verifiedThumbs);

    // Optional PNG / WebP converted variants of the best verified thumbnail when FFmpeg is available
    if (maxThumb && ffmpegInfo.available) {
      options.push({
        id: "yt-thumb-max-png",
        label: "Thumbnail — Lossless PNG",
        qualityLabel: maxThumb.qualityLabel,
        kind: "image",
        format: "PNG",
        mimeType: "image/png",
        resolution: maxThumb.resolution,
        width: maxThumb.width,
        height: maxThumb.height,
        hasVideo: false,
        hasAudio: false,
        sourceUrl: maxThumb.sourceUrl,
        available: true,
        requiresServerProcessing: true,
        note: "Converted from the highest verified YouTube thumbnail via FFmpeg",
      });
      options.push({
        id: "yt-thumb-max-webp",
        label: "Thumbnail — Modern WebP",
        qualityLabel: maxThumb.qualityLabel,
        kind: "image",
        format: "WebP",
        mimeType: "image/webp",
        resolution: maxThumb.resolution,
        width: maxThumb.width,
        height: maxThumb.height,
        hasVideo: false,
        hasAudio: false,
        sourceUrl: maxThumb.sourceUrl,
        available: true,
        requiresServerProcessing: true,
        note: "Compressed WebP export via FFmpeg",
      });
    }

    // Always offer a real structured metadata JSON export
    options.push({
      id: "yt-metadata-json",
      label: "Metadata Summary",
      qualityLabel: "Structured JSON",
      kind: "metadata",
      format: "JSON",
      mimeType: "application/json",
      hasVideo: false,
      hasAudio: false,
      available: true,
      requiresServerProcessing: true,
      note: "Verified title, creator, URL, and available artwork details",
    });

    const sourceResolution =
      ytdlpResult?.streamOptions.find((o) => o.kind === "video")?.resolution ??
      (apiItem?.contentDetails?.definition === "hd"
        ? "HD (source reported)"
        : maxThumb?.resolution
        ? `${maxThumb.resolution} thumbnail`
        : undefined);

    const hasStreams = Boolean(ytdlpResult && ytdlpResult.streamOptions.length > 0);
    const source: InspectedMedia["source"] = hasStreams
      ? "yt_dlp"
      : apiItem
      ? "youtube_data_api"
      : "oembed";

    const limitation = hasStreams
      ? undefined
      : ytdlpResult?.errorReason === "bot_check"
      ? {
          code: "YOUTUBE_BOT_CHECK",
          title: "YouTube blocked this cloud server's IP address",
          description:
            "Stream extraction is enabled on this server, but YouTube returned a bot/sign-in challenge for this datacenter IP. Verified metadata and thumbnails remain available. For reliable exports of videos you own, run the Docker image locally or download from YouTube Studio.",
          officialAlternativeLabel: "Open YouTube Studio",
          officialAlternativeUrl: "https://studio.youtube.com",
        }
      : ytdlpResult?.errorReason === "unavailable"
      ? {
          code: "VIDEO_UNAVAILABLE",
          title: "Video stream unavailable or restricted",
          description:
            "This video may be private, age-restricted, region-locked, or DRM-protected. MEDIAFLOW does not bypass those restrictions.",
          officialAlternativeLabel: "Open YouTube Studio",
          officialAlternativeUrl: "https://studio.youtube.com",
        }
      : {
          code: "VIDEO_STREAM_RESTRICTED",
          title: "Direct video & audio streams aren't active on this server",
          description:
            "To comply with YouTube's platform terms and avoid DRM or access-control bypasses, MEDIAFLOW does not scrape protected video streams by default. Verified metadata and every available thumbnail resolution are ready to download right now. If you own this video, you can download your original file from YouTube Studio or convert any local file in Utilities.",
          officialAlternativeLabel: "Open YouTube Studio",
          officialAlternativeUrl: "https://studio.youtube.com",
        };

    return {
      platform: "youtube",
      platformDisplayName: "YouTube",
      contentType: parsed.contentType,
      normalizedUrl: parsed.normalizedUrl,
      originalUrl: parsed.originalUrl,
      mediaId: videoId,
      title,
      authorName,
      authorUrl,
      description: description ? description.slice(0, 420) : undefined,
      publishedAt: apiItem?.snippet?.publishedAt,
      durationSeconds,
      sourceResolution,
      thumbnailUrl: primaryThumb,
      source,
      isCarousel: false,
      items: primaryThumb
        ? [
            {
              id: `yt-item-${videoId}`,
              index: 0,
              kind: "image",
              title,
              thumbnailUrl: primaryThumb,
              width: maxThumb?.width,
              height: maxThumb?.height,
              durationSeconds,
              options: verifiedThumbs,
            },
          ]
        : [],
      options,
      limitation,
      fetchedAt: new Date().toISOString(),
      cached: false,
    };
  }

  async getCapabilities(): Promise<CapabilityInfo> {
    const [ffmpeg, ytdlpInstalled] = await Promise.all([detectFfmpeg(), detectYtdlp()]);
    const streamActive = serverConfig.enableYtdlp && ytdlpInstalled;

    return {
      platform: "youtube",
      displayName: "YouTube",
      status: streamActive ? "active" : "limited",
      summary: streamActive
        ? "Official metadata, verified thumbnail exports, and opt-in authorized stream extraction enabled."
        : "Live public metadata via official oEmbed and verified thumbnail exports (JPG, PNG, WebP). Direct video/audio stream extraction is disabled by default.",
      supportedContentTypes: ["Standard videos", "YouTube Shorts", "Live & embed links"],
      availableFeatures: [
        "Official oEmbed metadata lookup",
        serverConfig.youtubeApiKey
          ? "YouTube Data API v3 duration & publish date"
          : "Thumbnail pixel & byte verification",
        ffmpeg.available ? "FFmpeg thumbnail conversion (PNG / WebP)" : "Direct CDN JPG thumbnail export",
        "Structured JSON metadata export",
        ...(streamActive ? ["Opt-in authorized stream format detection"] : []),
      ],
      limitations: [
        ...(streamActive
          ? []
          : ["Protected video/audio stream extraction is off by default (set MEDIAFLOW_ENABLE_YTDLP=true with yt-dlp only for authorized content)."]),
        "Private, age-restricted, and DRM-protected videos are never bypassed.",
        "Playlists are not currently supported; submit individual video links.",
      ],
      integrations: {
        oembed: true,
        officialApi: Boolean(serverConfig.youtubeApiKey),
        streamExtraction: streamActive,
        localProcessing: ffmpeg.available,
      },
    };
  }
}
