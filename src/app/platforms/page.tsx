"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Info, Server } from "lucide-react";
import { PlatformIcon } from "@/components/ui/Icons";
import { Badge, Card, Skeleton } from "@/components/ui/Primitives";
import { formatBytes } from "@/lib/format";
import type { ServerCapabilitiesResponse } from "@/lib/types";

export default function PlatformsPage() {
  const [caps, setCaps] = useState<ServerCapabilitiesResponse | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/media/capabilities")
      .then(async (res) => {
        if (!res.ok) throw new Error("Unable to load live server capabilities.");
        return (await res.json()) as ServerCapabilitiesResponse;
      })
      .then((data) => {
        if (active) setCaps(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load capabilities.");
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-[1000px] px-5 py-12 sm:px-6 sm:py-16">
      <div className="mb-10 space-y-3">
        <h1 className="text-[32px] leading-tight font-semibold tracking-[-0.03em] text-[var(--text-primary)] sm:text-[38px]">
          Supported platforms
        </h1>
        <p className="max-w-2xl text-[15px] leading-relaxed text-[var(--text-secondary)]">
          Live status queried directly from the MEDIAFLOW backend. Every platform
          adapter operates independently with honest reporting of available integrations
          and technical restrictions.
        </p>
      </div>

      {error && (
        <Card className="mb-6 flex items-center gap-2.5 border-[var(--error)]/30 bg-[var(--error-soft)] p-4 text-[14px] text-[var(--error)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </Card>
      )}

      {!caps && !error && (
        <div className="space-y-4">
          <Skeleton className="h-52 w-full rounded-[18px]" />
          <Skeleton className="h-52 w-full rounded-[18px]" />
        </div>
      )}

      {caps && (
        <div className="space-y-6">
          {caps.platforms.map((platform) => (
            <Card key={platform.platform} className="space-y-5 p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--text-primary)]">
                    <PlatformIcon platform={platform.platform} className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                      {platform.displayName}
                    </h2>
                    <p className="text-[13px] text-[var(--text-secondary)]">
                      {platform.supportedContentTypes.join(" · ")}
                    </p>
                  </div>
                </div>
                <Badge
                  tone={
                    platform.status === "active"
                      ? "success"
                      : platform.status === "configured"
                      ? "blue"
                      : "warning"
                  }
                >
                  {platform.status === "active"
                    ? "Full adapter active"
                    : platform.status === "configured"
                    ? "Official API configured"
                    : "Limited / compliant mode"}
                </Badge>
              </div>

              <p className="text-[14px] leading-relaxed text-[var(--text-secondary)]">
                {platform.summary}
              </p>

              <div className="grid gap-5 border-t border-[var(--border)] pt-5 md:grid-cols-2">
                <div className="space-y-2.5">
                  <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
                    Available right now
                  </h3>
                  <ul className="space-y-2">
                    {platform.availableFeatures.map((feat) => (
                      <li key={feat} className="flex items-start gap-2 text-[13px] text-[var(--text-secondary)]">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
                    Honest limitations
                  </h3>
                  <ul className="space-y-2">
                    {platform.limitations.map((lim) => (
                      <li key={lim} className="flex items-start gap-2 text-[13px] text-[var(--text-secondary)]">
                        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-blue)]" />
                        <span>{lim}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </Card>
          ))}

          {/* Runtime limits */}
          <Card className="space-y-4 p-6">
            <div className="flex items-center gap-2.5">
              <Server className="h-4 w-4 text-[var(--accent-blue)]" />
              <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
                Server runtime & disclosed limits
              </h2>
            </div>

            <dl className="grid grid-cols-2 gap-4 text-[13px] sm:grid-cols-3">
              <div>
                <dt className="text-[var(--text-muted)]">FFmpeg engine</dt>
                <dd className="mt-0.5 font-medium text-[var(--text-primary)]">
                  {caps.ffmpeg.available ? `Available (${caps.ffmpeg.version ?? "installed"})` : "Unavailable"}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Opt-in yt-dlp</dt>
                <dd className="mt-0.5 font-medium text-[var(--text-primary)]">
                  {caps.ytdlp.enabled && caps.ytdlp.available
                    ? "Enabled"
                    : caps.ytdlp.enabled
                    ? "Enabled (binary missing)"
                    : "Disabled by default"}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Max upload size</dt>
                <dd className="tabular-nums mt-0.5 font-medium text-[var(--text-primary)]">
                  {formatBytes(caps.limits.maxUploadBytes)}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Rate limit</dt>
                <dd className="tabular-nums mt-0.5 font-medium text-[var(--text-primary)]">
                  {caps.limits.rateLimitMax} req / {Math.round(caps.limits.rateLimitWindowMs / 1000)}s
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Request timeout</dt>
                <dd className="tabular-nums mt-0.5 font-medium text-[var(--text-primary)]">
                  {Math.round(caps.limits.requestTimeoutMs / 1000)}s
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Temp retention</dt>
                <dd className="tabular-nums mt-0.5 font-medium text-[var(--text-primary)]">
                  {Math.round(caps.limits.tempTtlMs / 60_000)} min max
                </dd>
              </div>
            </dl>
          </Card>

          <Card className="p-6">
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              Extensible adapter architecture
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-[var(--text-secondary)]">
              MEDIAFLOW isolates platform logic behind the <code className="rounded bg-[var(--bg-secondary)] px-1.5 py-0.5 text-[12px]">PlatformAdapter</code> interface. Additional platforms are not advertised until a compliant, tested service adapter is actually implemented and registered in <code className="rounded bg-[var(--bg-secondary)] px-1.5 py-0.5 text-[12px]">media.service.ts</code>.
            </p>
          </Card>
        </div>
      )}
    </div>
  );
}
