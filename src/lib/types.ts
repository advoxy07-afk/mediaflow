import { z } from "zod";

export const PlatformSchema = z.enum(["youtube", "instagram", "direct"]);
export type Platform = z.infer<typeof PlatformSchema>;

export const ContentTypeSchema = z.enum([
  "video",
  "short",
  "reel",
  "post",
  "carousel",
  "story",
  "highlight",
  "profile",
  "unknown",
]);
export type ContentType = z.infer<typeof ContentTypeSchema>;

export const MediaKindSchema = z.enum(["video", "audio", "image", "metadata"]);
export type MediaKind = z.infer<typeof MediaKindSchema>;

export interface MediaOption {
  id: string;
  label: string;
  qualityLabel: string;
  kind: MediaKind;
  format: string;
  mimeType: string;
  resolution?: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
  bitrateKbps?: number;
  hasVideo?: boolean;
  hasAudio?: boolean;
  sourceUrl?: string;
  available: boolean;
  requiresServerProcessing: boolean;
  note?: string;
}

export interface MediaItem {
  id: string;
  index: number;
  kind: "video" | "image";
  title: string;
  thumbnailUrl?: string;
  previewUrl?: string;
  width?: number;
  height?: number;
  durationSeconds?: number;
  options: MediaOption[];
}

export interface PlatformLimitation {
  code: string;
  title: string;
  description: string;
  officialAlternativeLabel?: string;
  officialAlternativeUrl?: string;
}

export interface InspectedMedia {
  platform: Platform;
  platformDisplayName: string;
  contentType: ContentType;
  normalizedUrl: string;
  originalUrl: string;
  mediaId?: string;
  title: string;
  authorName?: string;
  authorUrl?: string;
  description?: string;
  publishedAt?: string;
  durationSeconds?: number;
  sourceResolution?: string;
  thumbnailUrl?: string;
  source: "oembed" | "youtube_data_api" | "meta_oembed" | "yt_dlp" | "url_only";
  isCarousel: boolean;
  items: MediaItem[];
  options: MediaOption[];
  limitation?: PlatformLimitation;
  fetchedAt: string;
  cached: boolean;
}

export interface CapabilityInfo {
  platform: Platform;
  displayName: string;
  status: "active" | "limited" | "configured" | "unavailable";
  summary: string;
  supportedContentTypes: string[];
  availableFeatures: string[];
  limitations: string[];
  integrations: {
    oembed: boolean;
    officialApi: boolean;
    streamExtraction: boolean;
    localProcessing: boolean;
  };
}

export interface ServerCapabilitiesResponse {
  version: string;
  timestamp: string;
  ffmpeg: {
    available: boolean;
    version?: string;
  };
  ytdlp: {
    enabled: boolean;
    available: boolean;
  };
  limits: {
    maxUploadBytes: number;
    maxDownloadBytes: number;
    requestTimeoutMs: number;
    tempTtlMs: number;
    rateLimitMax: number;
    rateLimitWindowMs: number;
  };
  platforms: CapabilityInfo[];
}

export const InspectRequestSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, "Please enter a YouTube or Instagram URL.")
    .max(2048, "URL is too long."),
});

export const ProcessRequestSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, "Source URL is required.")
    .max(2048, "URL is too long."),
  optionId: z
    .string()
    .trim()
    .min(1, "Please select a media option.")
    .max(128),
  targetFormat: z
    .enum(["jpg", "jpeg", "png", "webp", "json", "mp4", "webm", "mp3", "m4a", "wav", "ogg", "flac"])
    .optional(),
});

export type ProcessJobStatus =
  | "queued"
  | "validating"
  | "fetching"
  | "processing"
  | "ready"
  | "error";

export interface ProcessJob {
  jobId: string;
  status: ProcessJobStatus;
  progress: number;
  stageLabel: string;
  platform: Platform;
  sourceUrl: string;
  optionId: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  downloadUrl?: string;
  error?: string;
  errorCode?: string;
  createdAt: number;
  updatedAt: number;
  expiresAt?: number;
}

export interface HistoryEntry {
  id: string;
  title: string;
  platform: Platform;
  sourceUrl: string;
  thumbnailUrl?: string;
  format: string;
  qualityLabel: string;
  status: "completed" | "failed" | "inspected";
  sizeBytes?: number;
  savedAt: string;
}

export interface UtilityFileReport {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  kind: "image" | "audio" | "video" | "other";
  width?: number;
  height?: number;
  durationSeconds?: number;
  codec?: string;
  audioCodec?: string;
  bitrateBps?: number;
  sampleRateHz?: number;
  channels?: number;
  fps?: number;
  container?: string;
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    retryable: boolean;
    details?: string;
  };
}

export class MediaflowError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly retryable: boolean;
  public readonly details?: string;

  constructor(
    code: string,
    message: string,
    options?: { status?: number; retryable?: boolean; details?: string }
  ) {
    super(message);
    this.name = "MediaflowError";
    this.code = code;
    this.status = options?.status ?? 400;
    this.retryable = options?.retryable ?? false;
    this.details = options?.details;
  }
}
