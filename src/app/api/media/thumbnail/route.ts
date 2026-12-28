import { NextRequest, NextResponse } from "next/server";
import { sniffMimeType } from "@/lib/image-meta";
import {
  fetchWithTimeout,
  isAllowedThumbnailHost,
  sanitizeError,
  validateSafeExternalUrl,
} from "@/lib/security";
import { MediaflowError } from "@/lib/types";

export const dynamic = "force-dynamic";

const MAX_THUMB_BYTES = 10 * 1024 * 1024;

export async function GET(request: NextRequest) {
  try {
    const rawUrl = request.nextUrl.searchParams.get("url")?.trim() || "";
    if (!rawUrl) {
      throw new MediaflowError("EMPTY_URL", "Missing thumbnail URL.", { status: 400 });
    }

    const parsed = validateSafeExternalUrl(rawUrl);
    if (!isAllowedThumbnailHost(parsed.hostname)) {
      throw new MediaflowError(
        "BLOCKED_HOST",
        "Thumbnail host is not permitted.",
        { status: 403 }
      );
    }

    const res = await fetchWithTimeout(
      parsed.toString(),
      { headers: { "User-Agent": "MEDIAFLOW/1.0" } },
      8000,
      2
    );
    if (!res.ok) {
      throw new MediaflowError("FETCH_FAILED", "Thumbnail could not be retrieved.", {
        status: 502,
      });
    }

    const contentLen = Number.parseInt(res.headers.get("content-length") ?? "0", 10);
    if (contentLen > MAX_THUMB_BYTES) {
      throw new MediaflowError("FILE_TOO_LARGE", "Thumbnail exceeds size limit.", {
        status: 413,
      });
    }

    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_THUMB_BYTES) {
      throw new MediaflowError("FILE_TOO_LARGE", "Thumbnail exceeds size limit.", {
        status: 413,
      });
    }

    const sniffed = sniffMimeType(buf);
    if (!sniffed) {
      throw new MediaflowError("INVALID_MEDIA_TYPE", "Response is not a valid image.", {
        status: 415,
      });
    }

    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": sniffed,
        "Content-Length": String(buf.byteLength),
        "Cache-Control": "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    const { status, body } = sanitizeError(err);
    return NextResponse.json(body, { status });
  }
}
