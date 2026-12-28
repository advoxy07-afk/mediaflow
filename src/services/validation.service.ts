import { validateSafeExternalUrl } from "@/lib/security";
import { MediaflowError, type ContentType, type Platform } from "@/lib/types";
import type { ParsedPlatformUrl } from "./adapters/adapter.types";

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "www.youtu.be",
]);

const INSTAGRAM_HOSTS = new Set([
  "instagram.com",
  "www.instagram.com",
  "m.instagram.com",
]);

const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const INSTAGRAM_SHORTCODE_RE = /^[a-zA-Z0-9_-]{5,40}$/;
const INSTAGRAM_USERNAME_RE = /^[a-zA-Z0-9._]{1,30}$/;

const INSTAGRAM_RESERVED_PATHS = new Set([
  "explore",
  "accounts",
  "about",
  "developer",
  "legal",
  "privacy",
  "terms",
  "directory",
  "direct",
  "api",
  "static",
  "download",
  "press",
  "help",
]);

export function detectPlatformFromUrl(raw: string): Platform | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    if (YOUTUBE_HOSTS.has(host)) return "youtube";
    if (INSTAGRAM_HOSTS.has(host)) return "instagram";
    return null;
  } catch {
    return null;
  }
}

export function isSupportedDomain(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return YOUTUBE_HOSTS.has(host) || INSTAGRAM_HOSTS.has(host);
}

export function parseYouTubeUrl(url: URL, originalUrl: string): ParsedPlatformUrl {
  const host = url.hostname.toLowerCase();
  const segments = url.pathname.split("/").filter(Boolean);
  let mediaId: string | undefined;
  let contentType: ContentType = "unknown";

  if (host === "youtu.be" || host === "www.youtu.be") {
    const id = segments[0];
    if (id && YOUTUBE_ID_RE.test(id)) {
      mediaId = id;
      contentType = "video";
    }
  } else if (segments[0] === "shorts" && segments[1] && YOUTUBE_ID_RE.test(segments[1])) {
    mediaId = segments[1];
    contentType = "short";
  } else if (segments[0] === "embed" && segments[1] && YOUTUBE_ID_RE.test(segments[1])) {
    mediaId = segments[1];
    contentType = "video";
  } else if (segments[0] === "live" && segments[1] && YOUTUBE_ID_RE.test(segments[1])) {
    mediaId = segments[1];
    contentType = "video";
  } else if (segments[0] === "watch") {
    const v = url.searchParams.get("v");
    if (v && YOUTUBE_ID_RE.test(v)) {
      mediaId = v;
      contentType = "video";
    }
  } else if (segments[0] === "playlist") {
    throw new MediaflowError(
      "UNSUPPORTED_MEDIA_TYPE",
      "Playlist links aren't supported yet. Please paste a single YouTube video or Short URL.",
      { status: 400 }
    );
  }

  if (!mediaId) {
    throw new MediaflowError(
      "INVALID_YOUTUBE_URL",
      "We couldn't find a valid YouTube video or Short ID in that link.",
      { status: 400 }
    );
  }

  const normalizedUrl =
    contentType === "short"
      ? `https://www.youtube.com/shorts/${mediaId}`
      : `https://www.youtube.com/watch?v=${mediaId}`;

  return {
    platform: "youtube",
    platformDisplayName: "YouTube",
    contentType,
    originalUrl,
    normalizedUrl,
    mediaId,
  };
}

export function parseInstagramUrl(url: URL, originalUrl: string): ParsedPlatformUrl {
  const segments = url.pathname.split("/").filter(Boolean);
  if (segments.length === 0) {
    throw new MediaflowError(
      "INVALID_INSTAGRAM_URL",
      "Please paste a specific Instagram Reel, post, story, or public profile URL.",
      { status: 400 }
    );
  }

  const first = segments[0].toLowerCase();

  // /reel/{code} or /reels/{code}
  if ((first === "reel" || first === "reels") && segments[1] && INSTAGRAM_SHORTCODE_RE.test(segments[1])) {
    const code = segments[1];
    return {
      platform: "instagram",
      platformDisplayName: "Instagram",
      contentType: "reel",
      originalUrl,
      normalizedUrl: `https://www.instagram.com/reel/${code}/`,
      mediaId: code,
    };
  }

  // /p/{code} or /tv/{code}
  if ((first === "p" || first === "tv") && segments[1] && INSTAGRAM_SHORTCODE_RE.test(segments[1])) {
    const code = segments[1];
    return {
      platform: "instagram",
      platformDisplayName: "Instagram",
      contentType: "post",
      originalUrl,
      normalizedUrl: `https://www.instagram.com/p/${code}/`,
      mediaId: code,
    };
  }

  // /{username}/reel/{code} or /{username}/p/{code}
  if (
    segments.length >= 3 &&
    (segments[1] === "reel" || segments[1] === "p") &&
    INSTAGRAM_SHORTCODE_RE.test(segments[2])
  ) {
    const isReel = segments[1] === "reel";
    const code = segments[2];
    return {
      platform: "instagram",
      platformDisplayName: "Instagram",
      contentType: isReel ? "reel" : "post",
      originalUrl,
      normalizedUrl: `https://www.instagram.com/${isReel ? "reel" : "p"}/${code}/`,
      mediaId: code,
      username: segments[0],
    };
  }

  // /stories/highlights/{id}
  if (first === "stories" && segments[1]?.toLowerCase() === "highlights" && segments[2]) {
    return {
      platform: "instagram",
      platformDisplayName: "Instagram",
      contentType: "highlight",
      originalUrl,
      normalizedUrl: `https://www.instagram.com/stories/highlights/${segments[2]}/`,
      mediaId: segments[2],
    };
  }

  // /stories/{username}/{id?}
  if (first === "stories" && segments[1] && INSTAGRAM_USERNAME_RE.test(segments[1])) {
    const id = segments[2];
    return {
      platform: "instagram",
      platformDisplayName: "Instagram",
      contentType: "story",
      originalUrl,
      normalizedUrl: id
        ? `https://www.instagram.com/stories/${segments[1]}/${id}/`
        : `https://www.instagram.com/stories/${segments[1]}/`,
      username: segments[1],
      mediaId: id,
    };
  }

  // /{username} public profile
  if (
    segments.length === 1 &&
    !INSTAGRAM_RESERVED_PATHS.has(first) &&
    INSTAGRAM_USERNAME_RE.test(segments[0])
  ) {
    return {
      platform: "instagram",
      platformDisplayName: "Instagram",
      contentType: "profile",
      originalUrl,
      normalizedUrl: `https://www.instagram.com/${segments[0]}/`,
      username: segments[0],
    };
  }

  throw new MediaflowError(
    "INVALID_INSTAGRAM_URL",
    "We couldn't recognize that Instagram link. Supported formats include Reels, posts, stories, highlights, and public profiles.",
    { status: 400 }
  );
}

export function validateAndParseMediaUrl(rawInput: string): ParsedPlatformUrl {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new MediaflowError("EMPTY_URL", "Please paste a YouTube or Instagram link.", {
      status: 400,
    });
  }

  // Reject bare schemes like javascript:, data:, file: explicitly
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    throw new MediaflowError(
      "UNSUPPORTED_PROTOCOL",
      "Only standard http and https links are supported.",
      { status: 400 }
    );
  }

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const parsed = validateSafeExternalUrl(withScheme);
  const host = parsed.hostname.toLowerCase();

  if (YOUTUBE_HOSTS.has(host)) {
    return parseYouTubeUrl(parsed, trimmed);
  }

  if (INSTAGRAM_HOSTS.has(host)) {
    return parseInstagramUrl(parsed, trimmed);
  }

  const ext = parsed.pathname.split(".").pop()?.toLowerCase() ?? "";
  if (
    parsed.pathname.includes(".") &&
    new Set([
      "mp4",
      "webm",
      "mov",
      "mp3",
      "m4a",
      "wav",
      "ogg",
      "flac",
      "jpg",
      "jpeg",
      "png",
      "webp",
      "gif",
    ]).has(ext)
  ) {
    return {
      platform: "direct",
      platformDisplayName: "Direct Link",
      contentType:
        ext === "mp4" || ext === "webm" || ext === "mov" ? "video" : "post",
      originalUrl: trimmed,
      normalizedUrl: parsed.toString(),
    };
  }

  throw new MediaflowError(
    "UNSUPPORTED_DOMAIN",
    "This domain isn't supported yet. Paste a YouTube link, an Instagram link, or a direct media file URL (.mp4, .mp3, .wav, .png, .jpg, .webp).",
    { status: 400 }
  );
}
