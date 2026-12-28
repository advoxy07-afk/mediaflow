"use client";

import React, { useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSearch,
  Image as ImageIcon,
  Music,
  Upload,
} from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { buildThumbnailProxyUrl, formatBytes, formatDuration } from "@/lib/format";
import type { InspectedMedia, UtilityFileReport } from "@/lib/types";

type TabId = "thumbnail" | "audio" | "image" | "inspect";

const TABS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "thumbnail", label: "Thumbnail viewer", icon: ImageIcon },
  { id: "audio", label: "Audio converter", icon: Music },
  { id: "image", label: "Image converter", icon: ImageIcon },
  { id: "inspect", label: "File inspector", icon: FileSearch },
];

export default function UtilitiesPage() {
  const { notify } = useToast();
  const [activeTab, setActiveTab] = useState<TabId>("thumbnail");

  // Thumbnail viewer state
  const [thumbUrl, setThumbUrl] = useState("");
  const [thumbLoading, setThumbLoading] = useState(false);
  const [thumbResult, setThumbResult] = useState<InspectedMedia | null>(null);
  const [thumbError, setThumbError] = useState("");

  // Shared file utility state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [utilLoading, setUtilLoading] = useState(false);
  const [utilError, setUtilError] = useState("");
  const [utilSuccess, setUtilSuccess] = useState("");
  const [report, setReport] = useState<UtilityFileReport | null>(null);

  // Audio options
  const [audioFormat, setAudioFormat] = useState<"mp3" | "m4a" | "wav" | "ogg" | "flac">("mp3");
  const [audioBitrate, setAudioBitrate] = useState<128 | 192 | 256 | 320>(192);

  // Image options
  const [imageFormat, setImageFormat] = useState<"webp" | "png" | "jpg">("webp");
  const [maxWidth, setMaxWidth] = useState("");

  function switchTab(next: TabId) {
    setActiveTab(next);
    setUtilError("");
    setUtilSuccess("");
    setReport(null);
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleThumbnailLookup(e: React.FormEvent) {
    e.preventDefault();
    if (!thumbUrl.trim()) {
      setThumbError("Please enter a YouTube or supported URL.");
      return;
    }
    setThumbLoading(true);
    setThumbError("");
    setThumbResult(null);

    try {
      const res = await fetch("/api/media/inspect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: thumbUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || "Could not retrieve thumbnails.");
      }
      setThumbResult(data as InspectedMedia);
    } catch (err) {
      setThumbError(err instanceof Error ? err.message : "Lookup failed.");
    } finally {
      setThumbLoading(false);
    }
  }

  async function downloadThumbOption(optionId: string, format: string) {
    if (!thumbResult) return;
    try {
      const res = await fetch("/api/media/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: thumbResult.normalizedUrl, optionId }),
      });
      const job = await res.json();
      if (!res.ok || !job.downloadUrl) {
        throw new Error(job?.error?.message || "Could not prepare thumbnail.");
      }
      const fileRes = await fetch(job.downloadUrl);
      if (!fileRes.ok) throw new Error("Failed to download image file.");
      const blob = await fileRes.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = job.fileName || `thumbnail.${format.toLowerCase()}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(objUrl), 10_000);
      notify(`Saved ${format} thumbnail`, "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Thumbnail export failed.", "error");
    }
  }

  async function runFileUtility(action: "inspect" | "convert-audio" | "convert-image") {
    if (!selectedFile) {
      setUtilError("Please choose a local file first.");
      return;
    }

    setUtilLoading(true);
    setUtilError("");
    setUtilSuccess("");

    try {
      const form = new FormData();
      form.append("file", selectedFile);
      form.append("action", action);

      if (action === "convert-audio") {
        form.append("targetFormat", audioFormat);
        form.append("bitrateKbps", String(audioBitrate));
      } else if (action === "convert-image") {
        form.append("targetFormat", imageFormat);
        if (maxWidth.trim()) form.append("maxWidth", maxWidth.trim());
      }

      const res = await fetch("/api/media/utility", {
        method: "POST",
        body: form,
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(errBody?.error?.message || "Processing failed.");
      }

      if (action === "inspect") {
        const data = (await res.json()) as UtilityFileReport;
        setReport(data);
        setUtilSuccess("File analyzed successfully.");
        return;
      }

      const disp = res.headers.get("content-disposition") || "";
      const match = /filename="([^"]+)"/.exec(disp);
      const downloadName = match?.[1] || `mediaflow-output.${action === "convert-audio" ? audioFormat : imageFormat}`;
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = downloadName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(objUrl), 10_000);

      setUtilSuccess(`Converted and saved ${downloadName} (${formatBytes(blob.size)}).`);
      notify(`Saved ${downloadName}`, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Operation failed.";
      setUtilError(msg);
      notify(msg, "error");
    } finally {
      setUtilLoading(false);
    }
  }

  const imageOptions = thumbResult?.options.filter((o) => o.kind === "image") ?? [];

  return (
    <div className="mx-auto max-w-[1000px] px-5 py-12 sm:px-6 sm:py-16">
      <div className="mb-10 space-y-3">
        <h1 className="text-[32px] leading-tight font-semibold tracking-[-0.03em] text-[var(--text-primary)] sm:text-[38px]">
          Media utilities
        </h1>
        <p className="max-w-2xl text-[15px] leading-relaxed text-[var(--text-secondary)]">
          Inspect public thumbnails or process media files you already own using
          MEDIAFLOW’s real server-side FFmpeg and ffprobe engine. Uploaded files
          are processed in temporary storage and deleted immediately after each request.
        </p>
      </div>

      {/* Tab switcher */}
      <div
        role="tablist"
        aria-label="Media utilities"
        className="mb-6 flex gap-1.5 overflow-x-auto rounded-[14px] border border-[var(--border)] bg-[var(--bg-secondary)] p-1.5"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchTab(tab.id)}
              className={`inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-2 rounded-[10px] px-4 text-[14px] font-medium transition-colors ${
                active
                  ? "bg-[var(--surface)] text-[var(--text-primary)] shadow-[var(--shadow-sm)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Thumbnail viewer */}
      {activeTab === "thumbnail" && (
        <motion.div
          key="thumb"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="space-y-6"
        >
          <Card className="p-5 sm:p-6">
            <form onSubmit={handleThumbnailLookup} className="flex flex-col gap-3 sm:flex-row">
              <label htmlFor="thumb-url-input" className="sr-only">
                YouTube or Instagram URL
              </label>
              <input
                id="thumb-url-input"
                type="url"
                value={thumbUrl}
                onChange={(e) => setThumbUrl(e.target.value)}
                placeholder="Paste a YouTube video or Short link to inspect all thumbnail sizes..."
                className="h-12 flex-1 rounded-[12px] border border-[var(--border)] bg-[var(--bg-secondary)] px-4 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-blue)] focus:outline-none"
              />
              <Button type="submit" variant="primary" size="lg" loading={thumbLoading}>
                Inspect thumbnails
                {!thumbLoading && <ArrowRight className="h-4 w-4" />}
              </Button>
            </form>
            {thumbError && (
              <p role="alert" className="mt-3 flex items-center gap-1.5 text-[13px] text-[var(--error)]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {thumbError}
              </p>
            )}
          </Card>

          {thumbResult && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
                  {thumbResult.title}
                </h2>
                <Badge tone="blue">{imageOptions.length} verified image{imageOptions.length === 1 ? "" : "s"}</Badge>
              </div>

              {imageOptions.length === 0 ? (
                <Card className="p-6 text-[14px] text-[var(--text-secondary)]">
                  {thumbResult.limitation?.description ||
                    "No publicly accessible thumbnail images were returned for this URL."}
                </Card>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {imageOptions.map((opt) => {
                    const src = buildThumbnailProxyUrl(opt.sourceUrl);
                    return (
                      <Card key={opt.id} className="overflow-hidden">
                        <div className="aspect-video w-full bg-[var(--bg-secondary)]">
                          {src && (
                            <img
                              src={src}
                              alt={`${thumbResult.title} — ${opt.label}`}
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-3 p-4">
                          <div className="min-w-0">
                            <p className="truncate text-[14px] font-medium text-[var(--text-primary)]">
                              {opt.label}
                            </p>
                            <p className="tabular-nums text-[12px] text-[var(--text-secondary)]">
                              {opt.qualityLabel} · {opt.format}
                              {opt.sizeBytes ? ` · ${formatBytes(opt.sizeBytes)}` : ""}
                            </p>
                          </div>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => downloadThumbOption(opt.id, opt.format)}
                          >
                            <Download className="h-3.5 w-3.5" />
                            Save
                          </Button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </motion.div>
      )}

      {/* Local file utilities (Audio / Image / Inspector) */}
      {activeTab !== "thumbnail" && (
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
        >
          <Card className="space-y-6 p-5 sm:p-7">
            <div className="space-y-1">
              <h2 className="text-[18px] font-semibold text-[var(--text-primary)]">
                {activeTab === "audio"
                  ? "Extract or convert audio"
                  : activeTab === "image"
                  ? "Convert or resize image"
                  : "Inspect file metadata"}
              </h2>
              <p className="text-[14px] text-[var(--text-secondary)]">
                {activeTab === "audio"
                  ? "Upload a video or audio file you own (up to 50 MB) to extract or convert its audio stream."
                  : activeTab === "image"
                  ? "Convert JPG, PNG, WebP, or GIF images while preserving quality or capping width."
                  : "Analyze real container, codec, resolution, duration, bitrate, and MIME type via ffprobe."}
              </p>
            </div>

            {/* File drop / pick area */}
            <label className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-[16px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-secondary)] px-6 py-10 text-center transition-colors hover:border-[var(--accent-blue)]/60">
              <span className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--surface)] text-[var(--accent-blue)]">
                <Upload className="h-5 w-5" />
              </span>
              <div className="space-y-1">
                <p className="text-[14px] font-medium text-[var(--text-primary)]">
                  {selectedFile ? selectedFile.name : "Choose a local file"}
                </p>
                <p className="tabular-nums text-[12px] text-[var(--text-muted)]">
                  {selectedFile
                    ? `${formatBytes(selectedFile.size)} · ${selectedFile.type || "unknown type"}`
                    : "Processed transiently on server and removed immediately"}
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept={
                  activeTab === "audio"
                    ? "audio/*,video/*"
                    : activeTab === "image"
                    ? "image/*"
                    : "image/*,audio/*,video/*"
                }
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setSelectedFile(f);
                  setUtilError("");
                  setUtilSuccess("");
                  setReport(null);
                }}
                className="sr-only"
              />
            </label>

            {activeTab === "audio" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="audio-format" className="text-[13px] font-medium text-[var(--text-secondary)]">
                    Output format
                  </label>
                  <select
                    id="audio-format"
                    value={audioFormat}
                    onChange={(e) => setAudioFormat(e.target.value as typeof audioFormat)}
                    className="h-11 w-full rounded-[11px] border border-[var(--border)] bg-[var(--bg-secondary)] px-3 text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-blue)] focus:outline-none"
                  >
                    <option value="mp3">MP3 (widely compatible)</option>
                    <option value="m4a">M4A / AAC (Apple friendly)</option>
                    <option value="wav">WAV (uncompressed PCM)</option>
                    <option value="ogg">OGG / Vorbis</option>
                    <option value="flac">FLAC (lossless)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="audio-bitrate" className="text-[13px] font-medium text-[var(--text-secondary)]">
                    Bitrate (lossy formats)
                  </label>
                  <select
                    id="audio-bitrate"
                    value={audioBitrate}
                    disabled={audioFormat === "wav" || audioFormat === "flac"}
                    onChange={(e) => setAudioBitrate(Number(e.target.value) as typeof audioBitrate)}
                    className="h-11 w-full rounded-[11px] border border-[var(--border)] bg-[var(--bg-secondary)] px-3 text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-blue)] focus:outline-none disabled:opacity-50"
                  >
                    <option value={128}>128 kbps</option>
                    <option value={192}>192 kbps (balanced)</option>
                    <option value={256}>256 kbps</option>
                    <option value={320}>320 kbps (high)</option>
                  </select>
                </div>
              </div>
            )}

            {activeTab === "image" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="image-format" className="text-[13px] font-medium text-[var(--text-secondary)]">
                    Target format
                  </label>
                  <select
                    id="image-format"
                    value={imageFormat}
                    onChange={(e) => setImageFormat(e.target.value as typeof imageFormat)}
                    className="h-11 w-full rounded-[11px] border border-[var(--border)] bg-[var(--bg-secondary)] px-3 text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-blue)] focus:outline-none"
                  >
                    <option value="webp">WebP (compact)</option>
                    <option value="png">PNG (lossless)</option>
                    <option value="jpg">JPG (universal)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="image-max-width" className="text-[13px] font-medium text-[var(--text-secondary)]">
                    Max width in px (optional)
                  </label>
                  <input
                    id="image-max-width"
                    type="number"
                    min={64}
                    max={4096}
                    value={maxWidth}
                    onChange={(e) => setMaxWidth(e.target.value)}
                    placeholder="Keep original width"
                    className="h-11 w-full rounded-[11px] border border-[var(--border)] bg-[var(--bg-secondary)] px-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-blue)] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {utilError && (
              <div role="alert" className="flex items-start gap-2 rounded-[11px] border border-[var(--error)]/25 bg-[var(--error-soft)] px-4 py-3 text-[13px] text-[var(--error)]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{utilError}</span>
              </div>
            )}

            {utilSuccess && (
              <div role="status" className="flex items-center gap-2 rounded-[11px] border border-[var(--success)]/25 bg-[var(--success-soft)] px-4 py-3 text-[13px] text-[var(--success)]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{utilSuccess}</span>
              </div>
            )}

            <div className="flex justify-end">
              <Button
                variant="primary"
                size="lg"
                disabled={!selectedFile}
                loading={utilLoading}
                onClick={() =>
                  runFileUtility(
                    activeTab === "audio"
                      ? "convert-audio"
                      : activeTab === "image"
                      ? "convert-image"
                      : "inspect"
                  )
                }
              >
                {activeTab === "audio"
                  ? `Convert to ${audioFormat.toUpperCase()}`
                  : activeTab === "image"
                  ? `Convert to ${imageFormat.toUpperCase()}`
                  : "Analyze file"}
              </Button>
            </div>

            {report && (
              <div className="border-t border-[var(--border)] pt-5">
                <h3 className="mb-3 text-[14px] font-semibold text-[var(--text-primary)]">
                  Verified file information
                </h3>
                <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                  <div>
                    <dt className="text-[12px] text-[var(--text-muted)]">File name</dt>
                    <dd className="mt-0.5 truncate text-[14px] font-medium text-[var(--text-primary)]">
                      {report.fileName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-[var(--text-muted)]">MIME type</dt>
                    <dd className="mt-0.5 text-[14px] font-medium text-[var(--text-primary)]">
                      {report.mimeType}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-[var(--text-muted)]">Size</dt>
                    <dd className="tabular-nums mt-0.5 text-[14px] font-medium text-[var(--text-primary)]">
                      {formatBytes(report.sizeBytes)}
                    </dd>
                  </div>
                  {report.container && (
                    <div>
                      <dt className="text-[12px] text-[var(--text-muted)]">Container</dt>
                      <dd className="mt-0.5 text-[14px] font-medium text-[var(--text-primary)]">
                        {report.container}
                      </dd>
                    </div>
                  )}
                  {report.width && report.height && (
                    <div>
                      <dt className="text-[12px] text-[var(--text-muted)]">Resolution</dt>
                      <dd className="tabular-nums mt-0.5 text-[14px] font-medium text-[var(--text-primary)]">
                        {report.width}×{report.height}
                      </dd>
                    </div>
                  )}
                  {report.durationSeconds !== undefined && (
                    <div>
                      <dt className="text-[12px] text-[var(--text-muted)]">Duration</dt>
                      <dd className="tabular-nums mt-0.5 text-[14px] font-medium text-[var(--text-primary)]">
                        {formatDuration(report.durationSeconds)}
                      </dd>
                    </div>
                  )}
                  {report.codec && (
                    <div>
                      <dt className="text-[12px] text-[var(--text-muted)]">Codec</dt>
                      <dd className="mt-0.5 text-[14px] font-medium uppercase text-[var(--text-primary)]">
                        {report.codec}
                      </dd>
                    </div>
                  )}
                  {report.sampleRateHz && (
                    <div>
                      <dt className="text-[12px] text-[var(--text-muted)]">Sample rate</dt>
                      <dd className="tabular-nums mt-0.5 text-[14px] font-medium text-[var(--text-primary)]">
                        {(report.sampleRateHz / 1000).toFixed(1)} kHz
                      </dd>
                    </div>
                  )}
                  {report.fps && (
                    <div>
                      <dt className="text-[12px] text-[var(--text-muted)]">Frame rate</dt>
                      <dd className="tabular-nums mt-0.5 text-[14px] font-medium text-[var(--text-primary)]">
                        {report.fps} fps
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            )}
          </Card>
        </motion.div>
      )}
    </div>
  );
}
