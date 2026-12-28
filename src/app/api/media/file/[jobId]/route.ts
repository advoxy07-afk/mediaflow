import fs from "node:fs/promises";
import { NextRequest, NextResponse } from "next/server";
import { sanitizeError, sanitizeFilename } from "@/lib/security";
import { MediaflowError } from "@/lib/types";
import { getJobFile } from "@/services/download.service";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ jobId: string }> }
) {
  try {
    const { jobId } = await context.params;
    if (!/^[a-f0-9]{16,64}$/i.test(jobId)) {
      throw new MediaflowError("INVALID_JOB_ID", "Invalid download identifier.", {
        status: 400,
      });
    }

    const fileInfo = getJobFile(jobId);
    if (!fileInfo) {
      throw new MediaflowError(
        "FILE_EXPIRED",
        "This temporary download has expired or is no longer available. Please regenerate it.",
        { status: 404 }
      );
    }

    const buffer = await fs.readFile(fileInfo.filePath);
    const safeName = sanitizeFilename(fileInfo.fileName);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": fileInfo.mimeType,
        "Content-Length": String(buffer.byteLength),
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    const { status, body } = sanitizeError(err);
    return NextResponse.json(body, { status });
  }
}
