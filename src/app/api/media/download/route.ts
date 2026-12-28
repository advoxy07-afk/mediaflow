import { NextRequest, NextResponse } from "next/server";
import {
  enforceRateLimit,
  fetchWithTimeout,
  isAllowedThumbnailHost,
  sanitizeError,
  sanitizeFilename,
} from "@/lib/security";
import { MediaflowError } from "@/lib/types";
import { convertImageBuffer } from "@/services/file.service";
import { mediaService } from "@/services/media.service";

export const dynamic = "force-dynamic";

/**
 * Stateless export endpoint safe for serverless platforms (e.g., Vercel).
 * Re-validates the URL and option, then streams verified JSON metadata or
 * allowlisted artwork directly without relying on shared in-memory Maps or /tmp.
 */
export async function GET(request: NextRequest) {
  try {
    enforceRateLimit(request.headers, "download");

    const rawUrl = request.nextUrl.searchParams.get("url")?.trim() || "";
    const optionId = request.nextUrl.searchParams.get("optionId")?.trim() || "";
    const targetFormat = request.nextUrl.searchParams.get("targetFormat")?.trim().toLowerCase() || "";

    if (!rawUrl || !optionId) {
      throw new MediaflowError(
        "VALIDATION_ERROR",
        "Missing required url or optionId parameter.",
        { status: 400 }
      );
    }

    const inspected = await mediaService.inspectUrl(rawUrl);
    const option = inspected.options.find((o) => o.id === optionId && o.available);
    if (!option) {
      throw new MediaflowError(
        "OPTION_NOT_FOUND",
        "The selected format or quality is not available for this media item.",
        { status: 404 }
      );
    }

    const baseTitle = sanitizeFilename(inspected.title || `${inspected.platform}-media`);

    if (option.kind === "metadata") {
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
      const safeName = sanitizeFilename(`${baseTitle}-metadata`, "json");

      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Length": String(buffer.byteLength),
          "Content-Disposition": `attachment; filename="${safeName}"`,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "private, no-store",
        },
      });
    }

    if (option.kind === "image" && option.sourceUrl) {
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

      let outBuffer: Buffer = Buffer.from(await res.arrayBuffer());
      let outMime = option.mimeType || "image/jpeg";
      let outExt = "jpg";

      const desired = (targetFormat || option.format).toLowerCase();
      if (desired === "png" || desired === "webp") {
        const converted = await convertImageBuffer(outBuffer, desired);
        outBuffer = converted.buffer;
        outMime = converted.mimeType;
        outExt = converted.ext;
      }

      const suffix =
        option.width && option.height ? `${option.width}x${option.height}` : "artwork";
      const safeName = sanitizeFilename(`${baseTitle}-${suffix}`, outExt);

      return new NextResponse(new Uint8Array(outBuffer), {
        status: 200,
        headers: {
          "Content-Type": outMime,
          "Content-Length": String(outBuffer.byteLength),
          "Content-Disposition": `attachment; filename="${safeName}"`,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "private, no-store",
        },
      });
    }

    throw new MediaflowError(
      "UNSUPPORTED_OPTION",
      "This export option requires asynchronous server processing via POST /api/media/process.",
      { status: 400 }
    );
  } catch (err) {
    const { status, body } = sanitizeError(err);
    return NextResponse.json(body, { status });
  }
}
