import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit, sanitizeError } from "@/lib/security";
import { InspectRequestSchema, MediaflowError } from "@/lib/types";
import { mediaService } from "@/services/media.service";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    enforceRateLimit(request.headers, "inspect");

    let json: unknown;
    try {
      json = await request.json();
    } catch {
      throw new MediaflowError("INVALID_JSON", "Invalid JSON request body.", {
        status: 400,
      });
    }

    const parsed = InspectRequestSchema.safeParse(json);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || "Please enter a valid URL.";
      throw new MediaflowError("VALIDATION_ERROR", msg, { status: 400 });
    }

    const result = await mediaService.inspectUrl(parsed.data.url);
    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    const { status, body } = sanitizeError(err);
    return NextResponse.json(body, { status });
  }
}
