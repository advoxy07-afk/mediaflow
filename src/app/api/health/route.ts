import { NextResponse } from "next/server";
import { serverConfig } from "@/lib/config";
import { cleanupExpiredTempFiles, detectFfmpeg, detectYtdlp } from "@/services/file.service";

export const dynamic = "force-dynamic";

export async function GET() {
  const [ffmpeg, ytdlpAvailable, cleanedTempFiles] = await Promise.all([
    detectFfmpeg(),
    detectYtdlp(),
    cleanupExpiredTempFiles(),
  ]);

  return NextResponse.json(
    {
      status: "ok",
      service: "MEDIAFLOW",
      version: serverConfig.appVersion,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      runtime: {
        node: process.version,
        ffmpegAvailable: ffmpeg.available,
        ffmpegVersion: ffmpeg.version ?? null,
        ytdlpEnabled: serverConfig.enableYtdlp,
        ytdlpAvailable,
        cleanedTempFiles,
      },
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
