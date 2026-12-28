import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { serverConfig } from "@/lib/config";
import { enforceRateLimit, sanitizeError, sanitizeFilename } from "@/lib/security";
import { MediaflowError } from "@/lib/types";
import {
  convertAudioBuffer,
  convertImageBuffer,
  probeMediaBuffer,
} from "@/services/file.service";

export const dynamic = "force-dynamic";

const ALLOWED_IMAGE_TARGETS = new Set(["jpg", "png", "webp"]);
const ALLOWED_AUDIO_TARGETS = new Set(["mp3", "m4a", "wav", "ogg", "flac"]);
const ALLOWED_BITRATES = new Set([128, 192, 256, 320]);

export async function POST(request: NextRequest) {
  try {
    enforceRateLimit(request.headers, "utility");

    const formData = await request.formData();
    const file = formData.get("file");
    const action = String(formData.get("action") ?? "inspect");

    if (!(file instanceof File)) {
      throw new MediaflowError("NO_FILE", "Please select a media file to process.", {
        status: 400,
      });
    }

    if (file.size === 0) {
      throw new MediaflowError("EMPTY_FILE", "The selected file is empty.", {
        status: 400,
      });
    }

    if (file.size > serverConfig.maxUploadBytes) {
      throw new MediaflowError(
        "FILE_TOO_LARGE",
        `File exceeds the ${Math.round(
          serverConfig.maxUploadBytes / (1024 * 1024)
        )} MB upload limit.`,
        { status: 413 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const originalName = sanitizeFilename(file.name || "media-file");
    const declaredMime = file.type || "application/octet-stream";

    if (action === "inspect") {
      const report = await probeMediaBuffer(buffer, originalName, declaredMime);
      return NextResponse.json(report, {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      });
    }

    if (action === "convert-image") {
      const targetFormat = String(formData.get("targetFormat") ?? "webp").toLowerCase();
      if (!ALLOWED_IMAGE_TARGETS.has(targetFormat)) {
        throw new MediaflowError("INVALID_FORMAT", "Unsupported target image format.", {
          status: 400,
        });
      }
      const rawMaxWidth = formData.get("maxWidth");
      const maxWidth =
        rawMaxWidth && String(rawMaxWidth).trim() !== ""
          ? Number.parseInt(String(rawMaxWidth), 10)
          : undefined;

      const converted = await convertImageBuffer(
        buffer,
        targetFormat as "jpg" | "png" | "webp",
        maxWidth
      );
      const baseName = path.basename(originalName, path.extname(originalName));
      const outName = sanitizeFilename(`${baseName}.${converted.ext}`, converted.ext);

      return new NextResponse(new Uint8Array(converted.buffer), {
        status: 200,
        headers: {
          "Content-Type": converted.mimeType,
          "Content-Length": String(converted.buffer.byteLength),
          "Content-Disposition": `attachment; filename="${outName}"`,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "private, no-store",
        },
      });
    }

    if (action === "convert-audio") {
      const targetFormat = String(formData.get("targetFormat") ?? "mp3").toLowerCase();
      if (!ALLOWED_AUDIO_TARGETS.has(targetFormat)) {
        throw new MediaflowError("INVALID_FORMAT", "Unsupported target audio format.", {
          status: 400,
        });
      }
      const rawBitrate = Number.parseInt(String(formData.get("bitrateKbps") ?? "192"), 10);
      const bitrate = (ALLOWED_BITRATES.has(rawBitrate) ? rawBitrate : 192) as
        | 128
        | 192
        | 256
        | 320;

      const converted = await convertAudioBuffer(
        buffer,
        originalName,
        targetFormat as "mp3" | "m4a" | "wav" | "ogg" | "flac",
        bitrate
      );

      return new NextResponse(new Uint8Array(converted.buffer), {
        status: 200,
        headers: {
          "Content-Type": converted.mimeType,
          "Content-Length": String(converted.buffer.byteLength),
          "Content-Disposition": `attachment; filename="${converted.safeName}"`,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "private, no-store",
        },
      });
    }

    throw new MediaflowError("INVALID_ACTION", "Unsupported utility action.", {
      status: 400,
    });
  } catch (err) {
    const { status, body } = sanitizeError(err);
    return NextResponse.json(body, { status });
  }
}
