import { serverConfig } from "@/lib/config";
import {
  MediaflowError,
  type InspectedMedia,
  type ProcessJob,
  type ServerCapabilitiesResponse,
} from "@/lib/types";
import type { PlatformAdapter } from "./adapters/adapter.types";
import { createProcessJob } from "./download.service";
import { DirectMediaService } from "./direct.service";
import { detectFfmpeg, detectYtdlp } from "./file.service";
import { InstagramService } from "./instagram.service";
import { retrieveMetadata } from "./metadata.service";
import { validateAndParseMediaUrl } from "./validation.service";
import { YouTubeService } from "./youtube.service";

/**
 * Adapter registry: add future platform integrations here without rewriting API routes.
 */
const PLATFORM_ADAPTERS: PlatformAdapter[] = [
  new YouTubeService(),
  new InstagramService(),
  new DirectMediaService(),
];

export class MediaService {
  private getAdapterForPlatform(platform: string): PlatformAdapter {
    const adapter = PLATFORM_ADAPTERS.find((a) => a.platform === platform);
    if (!adapter) {
      throw new MediaflowError(
        "UNSUPPORTED_PLATFORM",
        "No integration adapter is registered for this platform.",
        { status: 400 }
      );
    }
    return adapter;
  }

  async inspectUrl(rawUrl: string, options?: { bypassCache?: boolean }): Promise<InspectedMedia> {
    const parsed = validateAndParseMediaUrl(rawUrl);
    const adapter = this.getAdapterForPlatform(parsed.platform);
    return retrieveMetadata(parsed, adapter, options);
  }

  async processMedia(
    rawUrl: string,
    optionId: string,
    targetFormat?: string
  ): Promise<ProcessJob> {
    const inspected = await this.inspectUrl(rawUrl);
    return createProcessJob(inspected, optionId, targetFormat);
  }

  async getCapabilities(): Promise<ServerCapabilitiesResponse> {
    const [ffmpeg, ytdlpAvailable, platformCaps] = await Promise.all([
      detectFfmpeg(),
      detectYtdlp(),
      Promise.all(PLATFORM_ADAPTERS.map((a) => a.getCapabilities())),
    ]);

    return {
      version: serverConfig.appVersion,
      timestamp: new Date().toISOString(),
      ffmpeg,
      ytdlp: {
        enabled: serverConfig.enableYtdlp,
        available: ytdlpAvailable,
      },
      limits: {
        maxUploadBytes: serverConfig.maxUploadBytes,
        maxDownloadBytes: serverConfig.maxDownloadBytes,
        requestTimeoutMs: serverConfig.requestTimeoutMs,
        tempTtlMs: serverConfig.tempTtlMs,
        rateLimitMax: serverConfig.rateLimitMax,
        rateLimitWindowMs: serverConfig.rateLimitWindowMs,
      },
      platforms: platformCaps,
    };
  }
}

export const mediaService = new MediaService();
