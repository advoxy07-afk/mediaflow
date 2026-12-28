import type { CapabilityInfo, ContentType, InspectedMedia, Platform } from "@/lib/types";

export interface ParsedPlatformUrl {
  platform: Platform;
  platformDisplayName: string;
  contentType: ContentType;
  originalUrl: string;
  normalizedUrl: string;
  mediaId?: string;
  username?: string;
}

export interface PlatformAdapter {
  readonly platform: Platform;
  readonly displayName: string;
  matches(hostname: string): boolean;
  parseUrl(rawUrl: string): ParsedPlatformUrl;
  inspect(parsed: ParsedPlatformUrl): Promise<InspectedMedia>;
  getCapabilities(): Promise<CapabilityInfo>;
}
