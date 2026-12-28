import { NextResponse } from "next/server";
import { sanitizeError } from "@/lib/security";
import { mediaService } from "@/services/media.service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const capabilities = await mediaService.getCapabilities();
    return NextResponse.json(capabilities, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    const { status, body } = sanitizeError(err);
    return NextResponse.json(body, { status });
  }
}
