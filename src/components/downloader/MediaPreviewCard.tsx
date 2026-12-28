"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Info,
  Maximize2,
  RotateCcw,
  Wrench,
} from "lucide-react";
import { PlatformIcon } from "@/components/ui/Icons";
import { Badge, Button, Card } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { convertImageInBrowser, triggerBlobDownload } from "@/lib/browser-media";
import { buildThumbnailProxyUrl, formatBytes, formatDuration } from "@/lib/format";
import { addHistoryEntry } from "@/lib/history";
import type { InspectedMedia, ProcessJob } from "@/lib/types";
import { QualitySelector } from "./QualitySelector";

export function MediaPreviewCard({
  media,
  onReset,
}: {
  media: InspectedMedia;
  onReset: () => void;
}) {
  const { notify } = useToast();
  const [selectedId, setSelectedId] = useState<string>(media.options[0]?.id ?? "");
  const [phase, setPhase] = useState<"idle" | "preparing" | "downloading" | "done" | "error">("idle");
  const [statusText, setStatusText] = useState<string>("");
  const [progress, setProgress] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [activeCarouselIdx, setActiveCarouselIdx] = useState(0);
  const [imageSaveAs, setImageSaveAs] = useState<"orig" | "png" | "webp">("orig");

  const selectedOption = useMemo(
    () => media.options.find((o) => o.id === selectedId) ?? media.options[0],
    [media.options, selectedId]
  );

  const activeThumbRaw =
    media.isCarousel && media.items[activeCarouselIdx]?.thumbnailUrl
      ? media.items[activeCarouselIdx].thumbnailUrl
      : media.thumbnailUrl;
  const thumbSrc =
    media.platform === "direct" ? activeThumbRaw : buildThumbnailProxyUrl(activeThumbRaw);

  const isDirectVideo =
    media.platform === "direct" && media.options.some((o) => o.kind === "video");
  const isDirectAudio =
    media.platform === "direct" &&
    !isDirectVideo &&
    media.options.some((o) => o.kind === "audio");

  async function triggerRealDownload(downloadUrl: string, suggestedName?: string) {
    setPhase("downloading");
    setStatusText("Downloading file…");
    setProgress(20);

    const fileRes = await fetch(downloadUrl);
    if (!fileRes.ok) {
      throw new Error("The prepared file could not be downloaded. Please try again.");
    }

    const totalHeader = fileRes.headers.get("content-length");
    const total = totalHeader ? Number.parseInt(totalHeader, 10) : 0;

    let blob: Blob;
    if (fileRes.body && total > 0) {
      const reader = fileRes.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          setProgress(Math.min(99, Math.round((received / total) * 100)));
        }
      }
      blob = new Blob(chunks as BlobPart[], {
        type: fileRes.headers.get("content-type") || "application/octet-stream",
      });
    } else {
      blob = await fileRes.blob();
      setProgress(100);
    }

    // Optional instant browser-side PNG/WebP conversion for thumbnails on Vercel
    if (
      selectedOption?.kind === "image" &&
      media.platform !== "direct" &&
      (imageSaveAs === "png" || imageSaveAs === "webp")
    ) {
      setStatusText(`Converting to ${imageSaveAs.toUpperCase()} in browser…`);
      const converted = await convertImageInBrowser(
        blob,
        suggestedName || "mediaflow-thumbnail.jpg",
        imageSaveAs,
        { quality: 0.92 }
      );
      triggerBlobDownload(converted.blob, converted.fileName);
      return converted.blob.size;
    }

    triggerBlobDownload(blob, suggestedName || "mediaflow-export");
    return blob.size;
  }

  async function handleDownload() {
    if (!selectedOption) return;
    setPhase("preparing");
    setErrorMsg("");
    setStatusText("Preparing export…");
    setProgress(12);

    try {
      // Handle verified direct public media URLs cleanly without buffering through Vercel
      if (selectedOption.id === "direct-original" && selectedOption.sourceUrl) {
        try {
          const downloadedBytes = await triggerRealDownload(
            selectedOption.sourceUrl,
            media.title
          );
          addHistoryEntry({
            title: media.title,
            platform: media.platform,
            sourceUrl: media.normalizedUrl,
            thumbnailUrl: media.thumbnailUrl,
            format: selectedOption.format,
            qualityLabel: selectedOption.qualityLabel,
            status: "completed",
            sizeBytes: downloadedBytes,
          });
          setPhase("done");
          setProgress(100);
          setStatusText(`Saved ${media.title}`);
          notify(`Downloaded ${selectedOption.format}`, "success");
          return;
        } catch {
          // Cross-origin host blocks fetch(): open verified origin cleanly in a new tab
          window.open(selectedOption.sourceUrl, "_blank", "noopener,noreferrer");
          addHistoryEntry({
            title: media.title,
            platform: media.platform,
            sourceUrl: media.normalizedUrl,
            thumbnailUrl: media.thumbnailUrl,
            format: selectedOption.format,
            qualityLabel: selectedOption.qualityLabel,
            status: "completed",
            sizeBytes: selectedOption.sizeBytes,
          });
          setPhase("done");
          setProgress(100);
          setStatusText("Opened verified source file in a new tab");
          notify("Opened verified direct file (origin blocks cross-site fetch)", "info");
          return;
        }
      }

      const res = await fetch("/api/media/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: media.normalizedUrl,
          optionId: selectedOption.id,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          data?.error?.message || `Could not prepare this export (HTTP ${res.status}).`
        );
      }
      if (!data) {
        throw new Error("Unexpected response while preparing export.");
      }

      let job = data as ProcessJob;
      setProgress(job.progress || 35);
      setStatusText(job.stageLabel || "Processing…");

      // Poll if the server returned an async job (e.g. opt-in yt-dlp stream export)
      let attempts = 0;
      while (job.status !== "ready" && job.status !== "error" && attempts < 60) {
        await new Promise((r) => setTimeout(r, 1500));
        attempts += 1;
        const pollRes = await fetch(`/api/media/status?jobId=${encodeURIComponent(job.jobId)}`);
        if (!pollRes.ok) {
          throw new Error("Lost connection while checking export status.");
        }
        job = (await pollRes.json()) as ProcessJob;
        setProgress(job.progress || 50);
        setStatusText(job.stageLabel || "Processing…");
      }

      if (job.status === "error") {
        throw new Error(job.error || "Export failed on the server.");
      }
      if (job.status !== "ready" || !job.downloadUrl) {
        throw new Error("Export timed out before finishing. Please try again.");
      }

      const downloadedBytes = await triggerRealDownload(job.downloadUrl, job.fileName);

      addHistoryEntry({
        title: media.title,
        platform: media.platform,
        sourceUrl: media.normalizedUrl,
        thumbnailUrl: media.thumbnailUrl,
        format: selectedOption.kind === "image" && imageSaveAs !== "orig" ? imageSaveAs.toUpperCase() : selectedOption.format,
        qualityLabel: selectedOption.qualityLabel,
        status: "completed",
        sizeBytes: job.sizeBytes || downloadedBytes,
      });

      setPhase("done");
      setProgress(100);
      setStatusText(`Saved ${job.fileName ?? selectedOption.format}`);
      notify(`Downloaded ${selectedOption.kind === "image" && imageSaveAs !== "orig" ? imageSaveAs.toUpperCase() : selectedOption.format} (${selectedOption.qualityLabel})`, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Download failed. Please retry.";
      setPhase("error");
      setErrorMsg(msg);
      setStatusText("");
      setProgress(0);
      addHistoryEntry({
        title: media.title,
        platform: media.platform,
        sourceUrl: media.normalizedUrl,
        thumbnailUrl: media.thumbnailUrl,
        format: selectedOption.format,
        qualityLabel: selectedOption.qualityLabel,
        status: "failed",
      });
      notify(msg, "error");
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto mt-6 w-full max-w-[920px] text-left"
    >
      <Card className="overflow-hidden">
        <div className="grid gap-6 p-5 sm:p-7 md:grid-cols-[320px_1fr]">
          {/* Preview column */}
          <div className="space-y-4">
            <div className="relative aspect-video w-full overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--bg-secondary)]">
              {isDirectVideo ? (
                <video
                  src={media.normalizedUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className="h-full w-full object-contain bg-black"
                />
              ) : isDirectAudio ? (
                <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-4">
                  <PlatformIcon platform="direct" className="h-7 w-7 text-[var(--accent-blue)]" />
                  <audio
                    src={media.normalizedUrl}
                    controls
                    preload="metadata"
                    className="w-full"
                  />
                </div>
              ) : thumbSrc ? (
                <img
                  src={thumbSrc}
                  alt={media.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-[var(--text-muted)]">
                  <PlatformIcon platform={media.platform} className="h-8 w-8" />
                  <span className="text-[12px]">No public preview image available</span>
                </div>
              )}
              {media.durationSeconds !== undefined && (
                <span className="tabular-nums absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md bg-black/75 px-2 py-0.5 text-[12px] font-medium text-white backdrop-blur-sm">
                  <Clock className="h-3 w-3" />
                  {formatDuration(media.durationSeconds)}
                </span>
              )}
            </div>

            {media.isCarousel && media.items.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {media.items.map((item, idx) => {
                  const thumb = buildThumbnailProxyUrl(item.thumbnailUrl);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveCarouselIdx(idx)}
                      className={`h-14 w-14 shrink-0 cursor-pointer overflow-hidden rounded-[10px] border transition-colors ${
                        idx === activeCarouselIdx
                          ? "border-[var(--accent-blue)]"
                          : "border-[var(--border)] opacity-75 hover:opacity-100"
                      }`}
                    >
                      {thumb && (
                        <img
                          src={thumb}
                          alt={`Item ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="blue">
                  <PlatformIcon platform={media.platform} className="h-3.5 w-3.5" />
                  {media.platformDisplayName}
                </Badge>
                <Badge>{media.contentType.charAt(0).toUpperCase() + media.contentType.slice(1)}</Badge>
                {media.cached && <Badge tone="neutral">Cached</Badge>}
              </div>

              <h2 className="text-[18px] leading-snug font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                {media.title}
              </h2>

              {media.authorName && (
                <p className="text-[14px] text-[var(--text-secondary)]">
                  {media.authorUrl ? (
                    <a
                      href={media.authorUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 transition-colors hover:text-[var(--text-primary)]"
                    >
                      {media.authorName}
                      <ExternalLink className="h-3 w-3 opacity-60" />
                    </a>
                  ) : (
                    media.authorName
                  )}
                </p>
              )}

              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-[var(--border)] pt-3 text-[12px]">
                {media.sourceResolution && (
                  <div>
                    <dt className="text-[var(--text-muted)]">Source</dt>
                    <dd className="tabular-nums mt-0.5 flex items-center gap-1 font-medium text-[var(--text-primary)]">
                      <Maximize2 className="h-3 w-3 text-[var(--text-muted)]" />
                      {media.sourceResolution}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-[var(--text-muted)]">Metadata via</dt>
                  <dd className="mt-0.5 font-medium text-[var(--text-primary)]">
                    {media.source === "youtube_data_api"
                      ? "YouTube Data API"
                      : media.source === "oembed"
                      ? "Official oEmbed"
                      : media.source === "meta_oembed"
                      ? "Meta oEmbed"
                      : media.source === "yt_dlp"
                      ? "Authorized Stream"
                      : "URL Validation"}
                  </dd>
                </div>
              </dl>

              <a
                href={media.normalizedUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-[13px] text-[var(--accent-blue)] transition-opacity hover:opacity-80"
              >
                Open original link
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          {/* Options & download column */}
          <div className="flex flex-col justify-between gap-5 border-t border-[var(--border)] pt-5 md:border-t-0 md:border-l md:pt-0 md:pl-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[14px] font-medium text-[var(--text-primary)]">
                  Available exports
                </h3>
                <button
                  type="button"
                  onClick={onReset}
                  className="inline-flex cursor-pointer items-center gap-1 text-[13px] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  New link
                </button>
              </div>

              <QualitySelector
                options={media.options}
                selectedId={selectedOption?.id ?? ""}
                onSelect={(id) => {
                  setSelectedId(id);
                  if (phase === "done" || phase === "error") {
                    setPhase("idle");
                    setProgress(0);
                    setErrorMsg("");
                  }
                }}
                disabled={phase === "preparing" || phase === "downloading"}
              />

              {media.limitation && (
                <div className="rounded-[13px] border border-[var(--border)] bg-[var(--bg-secondary)] p-4">
                  <div className="flex items-start gap-2.5">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-blue)]" />
                    <div className="space-y-1.5 text-[13px]">
                      <p className="font-medium text-[var(--text-primary)]">
                        {media.limitation.title}
                      </p>
                      <p className="leading-relaxed text-[var(--text-secondary)]">
                        {media.limitation.description}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        {media.limitation.officialAlternativeUrl && (
                          <a
                            href={media.limitation.officialAlternativeUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-[var(--accent-blue)] hover:underline"
                          >
                            {media.limitation.officialAlternativeLabel || "Official export"}
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <Link
                          href="/utilities"
                          className="inline-flex items-center gap-1 text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                        >
                          <Wrench className="h-3.5 w-3.5" />
                          Convert a local file
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-3 border-t border-[var(--border)] pt-4">
              {(phase === "preparing" || phase === "downloading") && (
                <div className="space-y-2" aria-live="polite">
                  <div className="flex items-center justify-between text-[12px] text-[var(--text-secondary)]">
                    <span>{statusText}</span>
                    <span className="tabular-nums font-medium">{progress}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-secondary)]">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${progress}%` }}
                      transition={{ duration: 0.2 }}
                      className="h-full rounded-full bg-[var(--accent-blue)]"
                    />
                  </div>
                </div>
              )}

              {phase === "done" && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-[11px] border border-[var(--success)]/25 bg-[var(--success-soft)] px-3.5 py-2.5 text-[13px] text-[var(--success)]"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span className="truncate">{statusText}</span>
                </div>
              )}

              {phase === "error" && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[11px] border border-[var(--error)]/25 bg-[var(--error-soft)] px-3.5 py-2.5 text-[13px] text-[var(--error)]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2.5">
                  <p className="text-[12px] text-[var(--text-muted)]">
                    {selectedOption ? (
                      <>
                        {selectedOption.kind === "image" && media.platform !== "direct" && imageSaveAs !== "orig"
                          ? imageSaveAs.toUpperCase()
                          : selectedOption.format}{" "}
                        · {selectedOption.qualityLabel}
                        {selectedOption.sizeBytes ? ` · ${formatBytes(selectedOption.sizeBytes)}` : ""}
                      </>
                    ) : (
                      "Select an available export"
                    )}
                  </p>

                  {selectedOption?.kind === "image" && media.platform !== "direct" && (
                    <select
                      aria-label="Convert thumbnail format in browser"
                      value={imageSaveAs}
                      onChange={(e) => setImageSaveAs(e.target.value as typeof imageSaveAs)}
                      className="h-8 rounded-[8px] border border-[var(--border)] bg-[var(--bg-secondary)] px-2 text-[12px] font-medium text-[var(--text-primary)] focus:border-[var(--accent-blue)] focus:outline-none"
                    >
                      <option value="orig">Original JPG</option>
                      <option value="png">Convert → PNG</option>
                      <option value="webp">Convert → WebP</option>
                    </select>
                  )}
                </div>

                <Button
                  variant="primary"
                  size="lg"
                  disabled={!selectedOption}
                  loading={phase === "preparing" || phase === "downloading"}
                  onClick={handleDownload}
                  className="w-full sm:w-auto sm:min-w-[164px]"
                >
                  {phase === "preparing" || phase === "downloading" ? (
                    "Preparing..."
                  ) : phase === "error" ? (
                    <>
                      <RotateCcw className="h-4 w-4" />
                      Retry
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" />
                      Download
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </Card>
    </motion.div>
  );
}
