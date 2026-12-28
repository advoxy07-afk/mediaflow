import { serverConfig } from "@/lib/config";
import { fetchWithTimeout } from "@/lib/security";
import type { CapabilityInfo, InspectedMedia, MediaOption } from "@/lib/types";
import type { ParsedPlatformUrl, PlatformAdapter } from "./adapters/adapter.types";
import { detectFfmpeg } from "./file.service";

const INSTAGRAM_HOSTS = new Set([
  "instagram.com",
  "www.instagram.com",
  "m.instagram.com",
]);

interface MetaOembedResponse {
  title?: string;
  author_name?: string;
  author_url?: string;
  thumbnail_url?: string;
  thumbnail_width?: number;
  thumbnail_height?: number;
}

const CONTENT_LABELS: Record<string, string> = {
  reel: "Public Reel",
  post: "Public Post / Carousel",
  story: "Story",
  highlight: "Highlight",
  profile: "Public Profile",
  unknown: "Instagram Link",
};

export class InstagramService implements PlatformAdapter {
  readonly platform = "instagram" as const;
  readonly displayName = "Instagram";

  matches(hostname: string): boolean {
    return INSTAGRAM_HOSTS.has(hostname.toLowerCase());
  }

  parseUrl(): ParsedPlatformUrl {
    throw new Error("Use validation.service.ts to parse platform URLs.");
  }

  async inspect(parsed: ParsedPlatformUrl): Promise<InspectedMedia> {
    const token = serverConfig.metaOembedToken;
    const contentLabel = CONTENT_LABELS[parsed.contentType] ?? "Instagram Link";

    if (
      token &&
      (parsed.contentType === "reel" || parsed.contentType === "post")
    ) {
      try {
        const endpoint = `https://graph.facebook.com/v21.0/instagram_oembed?url=${encodeURIComponent(
          parsed.normalizedUrl
        )}&access_token=${encodeURIComponent(token)}`;
        const res = await fetchWithTimeout(endpoint, {
          headers: { "User-Agent": "MEDIAFLOW/1.0" },
        });
        if (res.ok) {
          const data = (await res.json()) as MetaOembedResponse;
          const options: MediaOption[] = [];
          if (data.thumbnail_url) {
            options.push({
              id: "ig-thumb-orig",
              label: "Preview Cover Image",
              qualityLabel:
                data.thumbnail_width && data.thumbnail_height
                  ? `${data.thumbnail_width}×${data.thumbnail_height}`
                  : "Source Preview",
              kind: "image",
              format: "JPG",
              mimeType: "image/jpeg",
              width: data.thumbnail_width,
              height: data.thumbnail_height,
              sourceUrl: data.thumbnail_url,
              available: true,
              requiresServerProcessing: false,
              note: "Official Meta oEmbed thumbnail",
            });
          }
          options.push({
            id: "ig-metadata-json",
            label: "Metadata Summary",
            qualityLabel: "Structured JSON",
            kind: "metadata",
            format: "JSON",
            mimeType: "application/json",
            available: true,
            requiresServerProcessing: true,
            note: "Normalized link and official oEmbed metadata",
          });

          return {
            platform: "instagram",
            platformDisplayName: "Instagram",
            contentType: parsed.contentType,
            normalizedUrl: parsed.normalizedUrl,
            originalUrl: parsed.originalUrl,
            mediaId: parsed.mediaId,
            title: data.title?.trim() || `${contentLabel} by @${data.author_name ?? "creator"}`,
            authorName: data.author_name ? `@${data.author_name}` : undefined,
            authorUrl: data.author_url,
            sourceResolution:
              data.thumbnail_width && data.thumbnail_height
                ? `${data.thumbnail_width}×${data.thumbnail_height}`
                : undefined,
            thumbnailUrl: data.thumbnail_url,
            source: "meta_oembed",
            isCarousel: false,
            items: data.thumbnail_url
              ? [
                  {
                    id: `ig-item-${parsed.mediaId ?? "0"}`,
                    index: 0,
                    kind: "image",
                    title: data.title?.trim() || contentLabel,
                    thumbnailUrl: data.thumbnail_url,
                    width: data.thumbnail_width,
                    height: data.thumbnail_height,
                    options: options.filter((o) => o.kind === "image"),
                  },
                ]
              : [],
            options,
            limitation: {
              code: "INSTAGRAM_DIRECT_DOWNLOAD_RESTRICTED",
              title: "Full video and carousel file downloads require Meta authorization",
              description:
                "Official Meta oEmbed returns verified metadata and cover previews, but does not grant anonymous downloads of raw Reel videos, multi-item carousels, or stories. To protect user privacy, MEDIAFLOW never asks for Instagram passwords or session cookies.",
              officialAlternativeLabel: "Download Your Information (Meta)",
              officialAlternativeUrl: "https://accountscenter.instagram.com/info_and_permissions/",
            },
            fetchedAt: new Date().toISOString(),
            cached: false,
          };
        }
      } catch {
        // Fall through to honest limitation response
      }
    }

    const reason =
      parsed.contentType === "story" || parsed.contentType === "highlight"
        ? "Instagram stories and highlights require an authenticated Instagram account and cannot be retrieved anonymously without collecting private credentials or session cookies."
        : parsed.contentType === "profile"
        ? "Instagram blocks unauthenticated automated retrieval of full-resolution profile photos. To protect your account, MEDIAFLOW never requests passwords or session cookies."
        : "Instagram restricts anonymous automated retrieval of Reels, video posts, images, and carousel items without an approved Meta oEmbed App Access Token (META_OEMBED_TOKEN). MEDIAFLOW refuses to scrape protected endpoints or collect session cookies.";

    return {
      platform: "instagram",
      platformDisplayName: "Instagram",
      contentType: parsed.contentType,
      normalizedUrl: parsed.normalizedUrl,
      originalUrl: parsed.originalUrl,
      mediaId: parsed.mediaId,
      title: parsed.username
        ? `@${parsed.username} — ${contentLabel}`
        : `Instagram ${contentLabel}${parsed.mediaId ? ` (${parsed.mediaId})` : ""}`,
      authorName: parsed.username ? `@${parsed.username}` : undefined,
      authorUrl: parsed.username ? `https://www.instagram.com/${parsed.username}/` : undefined,
      source: "url_only",
      isCarousel: false,
      items: [],
      options: [
        {
          id: "ig-metadata-json",
          label: "Normalized Link Report",
          qualityLabel: "Structured JSON",
          kind: "metadata",
          format: "JSON",
          mimeType: "application/json",
          available: true,
          requiresServerProcessing: true,
          note: "Exports the validated, normalized link and platform classification",
        },
      ],
      limitation: {
        code: token ? "INSTAGRAM_OEMBED_UNAVAILABLE" : "META_TOKEN_NOT_CONFIGURED",
        title: "Direct Instagram media retrieval isn't available without official Meta access",
        description: reason,
        officialAlternativeLabel: "Use Meta's official data export",
        officialAlternativeUrl: "https://accountscenter.instagram.com/info_and_permissions/",
      },
      fetchedAt: new Date().toISOString(),
      cached: false,
    };
  }

  async getCapabilities(): Promise<CapabilityInfo> {
    const ffmpeg = await detectFfmpeg();
    const hasToken = Boolean(serverConfig.metaOembedToken);

    return {
      platform: "instagram",
      displayName: "Instagram",
      status: hasToken ? "configured" : "limited",
      summary: hasToken
        ? "Official Meta oEmbed App Token is configured for public Reel and post metadata."
        : "Validates and normalizes public Reel, post, story, highlight, and profile links. Full media retrieval requires an approved META_OEMBED_TOKEN.",
      supportedContentTypes: [
        "Public Reels",
        "Public posts & carousels",
        "Stories & highlights (classification)",
        "Public profile links",
      ],
      availableFeatures: [
        "Strict URL validation & normalization",
        "Content-type classification (Reel, Post, Story, Profile)",
        ...(hasToken ? ["Official Meta oEmbed metadata & cover preview"] : []),
        "Official Meta export guidance",
        "Normalized link JSON report",
      ],
      limitations: [
        ...(hasToken
          ? []
          : ["META_OEMBED_TOKEN is not set on this server, so anonymous metadata retrieval is unavailable."]),
        "Private accounts, authenticated stories, and session-gated carousels are never bypassed.",
        "MEDIAFLOW never asks for Instagram passwords or session cookies.",
      ],
      integrations: {
        oembed: hasToken,
        officialApi: hasToken,
        streamExtraction: false,
        localProcessing: ffmpeg.available,
      },
    };
  }
}
