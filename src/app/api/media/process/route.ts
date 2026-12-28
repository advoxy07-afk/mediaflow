import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit, sanitizeError } from "@/lib/security";
import { MediaflowError, ProcessRequestSchema } from "@/lib/types";
import { mediaService } from "@/services/media.service";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    enforceRateLimit(request.headers, "process");

    let json: unknown;
    try {
      json = await request.json();
    } catch {
      throw new MediaflowError("INVALID_JSON", "Invalid JSON request body.", {
        status: 400,
      });
    }

    const parsed = ProcessRequestSchema.safeParse(json);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || "Invalid processing request.";
      throw new MediaflowError("VALIDATION_ERROR", msg, { status: 400 });
    }

    const job = await mediaService.processMedia(
      parsed.data.url,
      parsed.data.optionId,
      parsed.data.targetFormat
    );

    if (job.status === "error") {
      throw new MediaflowError(
        job.errorCode || "PROCESSING_ERROR",
        job.error || "Unable to prepare this export.",
        { status: 422, retryable: true }
      );
    }

    return NextResponse.json(job, {
      status: job.status === "ready" ? 200 : 202,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    const { status, body } = sanitizeError(err);
    return NextResponse.json(body, { status });
  }
}
