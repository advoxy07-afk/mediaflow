import { NextRequest, NextResponse } from "next/server";
import { sanitizeError } from "@/lib/security";
import { MediaflowError } from "@/lib/types";
import { getJob } from "@/services/download.service";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const jobId = request.nextUrl.searchParams.get("jobId")?.trim() || "";
    if (!/^[a-f0-9]{16,64}$/i.test(jobId)) {
      throw new MediaflowError("INVALID_JOB_ID", "Invalid job identifier.", {
        status: 400,
      });
    }

    const job = getJob(jobId);
    if (!job) {
      throw new MediaflowError(
        "JOB_NOT_FOUND",
        "This export job has expired or could not be found. Please start a new export.",
        { status: 404 }
      );
    }

    return NextResponse.json(job, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    const { status, body } = sanitizeError(err);
    return NextResponse.json(body, { status });
  }
}
