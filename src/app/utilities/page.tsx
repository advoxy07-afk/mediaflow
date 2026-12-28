"use client";

import React, { useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSearch,
  Film,
  Image as ImageIcon,
  Music,
  Upload,
} from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import {
  captureVideoFrameInBrowser,
  convertAudioInBrowser,
  convertImageInBrowser,
  inspectMediaInBrowser,
  triggerBlobDownload,
} from "@/lib/browser-media";
import { buildThumbnailProxyUrl, formatBytes, formatDuration } from "@/lib/format";
import type { InspectedMedia, UtilityFileReport } from "@/lib/types";

type TabId = "thumbnail" | "audio" | "image" | "frames" | "inspect";

const TABS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "thumbnail", label: "Thumbnails", icon: ImageIcon },
  { id: "audio", label: "Audio", icon: Music },
  { id: "image", label: "Images", icon: ImageIcon },
  { id: "frames", label: "Video frames", icon: Film },
  { id: "inspect", label: "Inspector", icon: FileSearch },
];

export default function UtilitiesPage() {
  const { notify } = useToast();
  const [activeTab, setActiveTab] = useState<TabId>("thumbnail");

  // Thumbnail viewer state
  const [thumbUrl, setThumbUrl] = useState("");
  const [thumbLoading, setThumbLoading] = useState(false);
  const [thumbResult, setThumbResult] = useState<InspectedMedia | null>(null);
  const [thumbError, setThumbError] = useState("");
  const [thumbExportFormat, setThumbExportFormat] = useState<"orig" | "png" | "webp">("orig");

  // Shared local file utility state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [utilLoading, setUtilLoading] = useState(false);
  const [utilStage, setUtilStage] = useState("");
  const [utilProgress, setUtilProgress] = useState(0);
  const [utilError, setUtilError] = useState("");
  const [utilSuccess, setUtilSuccess] = useState("");
  const [report, setReport] = useState<UtilityFileReport | null>(null);

  // Audio options
  const [audioFormat, setAudioFormat] = useState<"mp3" | "m4a" | "wav" | "ogg" | "flac">("mp3");
  const [audioBitrate, setAudioBitrate] = useState<128 | 192 | 256 | 320>(192);

  // Image options
  const [imageFormat, setImageFormat] = useState<"webp" | "png" | "jpg">("webp");
  const [imageQuality, setImageQuality] = useState(90);
  const [maxWidth, setMaxWidth] = useState("");

  // Video frame grabber options
  const [frameTime, setFrameTime] = useState(0);
  const [frameDuration, setFrameDuration] = useState(0);
  const [frameFormat, setFrameFormat] = useState<"png" | "jpg" | "webp">("png");

  function switchTab(next: TabId) {
    setActiveTab(next);
    setUtilError("");
    setUtilSuccess("");
    setUtilStage("");
    setUtilProgress(0);
    setReport(null);
    setSelectedFile(null);
    setFrameTime(0);
    setFrameDuration(0);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleFileSelected(file: File | null) {
    setSelectedFile(file);
    setUtilError("");
    setUtilSuccess("");
    setUtilStage("");
    setUtilProgress(0);
    setReport(null);
    setFrameTime(0);
    setFrameDuration(0);

    if (file && activeTab === "frames") {
      try {
        const info = await inspectMediaInBrowser(file);
        if (info.durationSeconds) setFrameDuration(info.durationSeconds);
      } catch {
        // ignore preview metadata error
      }
    }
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
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error?.message || `Could not retrieve thumbnails (HTTP ${res.status}).`);
      }
      setThumbResult(data as InspectedMedia);
    } catch (err) {
      setThumbError(err instanceof Error ? err.message : "Lookup failed.");
    } finally {
      setThumbLoading(false);
    }
  }

  async function downloadThumbOption(optionId: string, format: string, sourceUrl?: string) {
    if (!thumbResult) return;
    try {
      const params = new URLSearchParams({
        url: thumbResult.normalizedUrl,
        optionId,
      });
      const proxyRes = await fetch(
        sourceUrl ? `/api/media/thumbnail?url=${encodeURIComponent(sourceUrl)}` : `/api/media/download?${params.toString()}`
      );
      if (!proxyRes.ok) throw new Error("Failed to download thumbnail image.");
      const sourceBlob = await proxyRes.blob();

      if (thumbExportFormat === "png" || thumbExportFormat === "webp") {
        const converted = await convertImageInBrowser(
          sourceBlob,
          `thumbnail-${optionId}.jpg`,
          thumbExportFormat,
          { quality: 0.92 }
        );
        triggerBlobDownload(converted.blob, converted.fileName);
        notify(`Saved ${thumbExportFormat.toUpperCase()} thumbnail (${converted.width}×${converted.height})`, "success");
      } else {
        const ext = format.toLowerCase();
        triggerBlobDownload(sourceBlob, `mediaflow-${optionId}.${ext}`);
        notify(`Saved ${format} thumbnail`, "success");
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Thumbnail export failed.", "error");
    }
  }

  async function runLocalUtility() {
    if (!selectedFile) {
      setUtilError("Please choose a local file first.");
      return;
    }

    setUtilLoading(true);
    setUtilError("");
    setUtilSuccess("");
    setUtilProgress(0);
    setUtilStage("");

    try {
      if (activeTab === "inspect") {
        setUtilStage("Inspecting file locally…");
        const localReport = await inspectMediaInBrowser(selectedFile);
        setReport(localReport);
        setUtilSuccess("Analyzed instantaneously in your browser (zero upload).");
        return;
      }

      if (activeTab === "image") {
        setUtilStage(`Converting to ${imageFormat.toUpperCase()} in your browser…`);
        const parsedWidth = maxWidth.trim() ? Number.parseInt(maxWidth.trim(), 10) : undefined;
        const result = await convertImageInBrowser(
          selectedFile,
          selectedFile.name,
          imageFormat,
          {
            maxWidth: parsedWidth,
            quality: imageQuality / 100,
          }
        );
        triggerBlobDownload(result.blob, result.fileName);
        setUtilSuccess(
          `Saved ${result.fileName} (${result.width}×${result.height}, ${formatBytes(result.blob.size)}) — processed locally.`
        );
        notify(`Saved ${result.fileName}`, "success");
        return;
      }

      if (activeTab === "frames") {
        setUtilStage("Capturing full-resolution video frame…");
        const frame = await captureVideoFrameInBrowser(selectedFile, frameTime, frameFormat);
        triggerBlobDownload(frame.blob, frame.fileName);
        setUtilSuccess(
          `Captured ${frame.fileName} (${frame.width}×${frame.height}, ${formatBytes(frame.blob.size)}).`
        );
        notify(`Saved frame ${frame.fileName}`, "success");
        return;
      }

      if (activeTab === "audio") {
        const result = await convertAudioInBrowser(selectedFile, audioFormat, audioBitrate, {
          onStage: (label) => setUtilStage(label),
          onProgress: (pct) => setUtilProgress(pct),
        });
        triggerBlobDownload(result.blob, result.fileName);
        setUtilSuccess(
          `Saved ${result.fileName} (${formatBytes(result.blob.size)}) — converted locally with ffmpeg.wasm.`
        );
        notify(`Saved ${result.fileName}`, "success");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Operation failed.";
      setUtilError(msg);
      notify(msg, "error");
    } finally {
      setUtilLoading(false);
      setUtilStage("");
    }
  }

  const imageOptions = thumbResult?.options.filter((o) => o.kind === "image") ?? [];

  return (
    <div className="mx-auto max-w-[1000px] px-5 py-12 sm:px-6 sm:py-16">
      <div className="mb-10 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-[32px] leading-tight font-semibold tracking-[-0.03em] text-[var(--text-primary)] sm:text-[38px]">
            Media utilities
          </h1>
          <Badge tone="success">100% free · Runs in browser</Badge>
        </div>
        <p className="max-w-2xl text-[15px] leading-relaxed text-[var(--text-secondary)]">
          Zero-upload tools that run directly on your device—no file-size server caps,
          no waiting queues, and your local files never leave your browser.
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
              className={`inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-2 rounded-[10px] px-3.5 text-[14px] font-medium transition-colors ${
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
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
                  {thumbResult.title}
                </h2>
                <div className="flex items-center gap-2">
                  <label htmlFor="thumb-export-fmt" className="text-[12px] text-[var(--text-secondary)]">
                    Save as:
                  </label>
                  <select
                    id="thumb-export-fmt"
                    value={thumbExportFormat}
                    onChange={(e) => setThumbExportFormat(e.target.value as typeof thumbExportFormat)}
                    className="h-8 rounded-[9px] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[12px] font-medium text-[var(--text-primary)] focus:border-[var(--accent-blue)] focus:outline-none"
                  >
                    <option value="orig">Original (JPG)</option>
                    <option value="png">Lossless PNG</option>
                    <option value="webp">Compact WebP</option>
                  </select>
                  <Badge tone="blue">
                    {imageOptions.length} verified
                  </Badge>
                </div>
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
                              {opt.qualityLabel} · {thumbExportFormat === "orig" ? opt.format : thumbExportFormat.toUpperCase()}
                              {opt.sizeBytes ? ` · ${formatBytes(opt.sizeBytes)}` : ""}
                            </p>
                          </div>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => downloadThumbOption(opt.id, opt.format, opt.sourceUrl)}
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

      {/* Local zero-upload browser utilities */}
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
                  ? "Extract or convert audio (in browser)"
                  : activeTab === "image"
                  ? "Convert or resize image (instant)"
                  : activeTab === "frames"
                  ? "Capture video frame (instant)"
                  : "Inspect file metadata (instant)"}
              </h2>
              <p className="text-[14px] text-[var(--text-secondary)]">
                {activeTab === "audio"
                  ? "Extract audio from video or convert audio to MP3, M4A, WAV, OGG, or FLAC using ffmpeg.wasm directly on your device. First run downloads the ~30 MB core once."
                  : activeTab === "image"
                  ? "Convert JPG, PNG, WebP, or GIF images locally via Canvas—instantaneous and completely private."
                  : activeTab === "frames"
                  ? "Grab a full-resolution PNG, JPG, or WebP still frame from any local video file without uploading it."
                  : "Read real container, dimensions, duration, estimated bitrate, MIME type, and file size locally."}
              </p>
            </div>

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
                    : "Stays 100% on your device — never uploaded"}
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
                    : activeTab === "frames"
                    ? "video/*"
                    : "image/*,audio/*,video/*"
                }
                onChange={(e) => void handleFileSelected(e.target.files?.[0] ?? null)}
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
              <div className="grid gap-4 sm:grid-cols-3">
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
                  <label htmlFor="image-quality" className="text-[13px] font-medium text-[var(--text-secondary)]">
                    Quality ({imageQuality}%)
                  </label>
                  <input
                    id="image-quality"
                    type="range"
                    min={40}
                    max={100}
                    disabled={imageFormat === "png"}
                    value={imageQuality}
                    onChange={(e) => setImageQuality(Number(e.target.value))}
                    className="h-11 w-full accent-[var(--accent-blue)] disabled:opacity-40"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="image-max-width" className="text-[13px] font-medium text-[var(--text-secondary)]">
                    Max width px (optional)
                  </label>
                  <input
                    id="image-max-width"
                    type="number"
                    min={64}
                    max={8192}
                    value={maxWidth}
                    onChange={(e) => setMaxWidth(e.target.value)}
                    placeholder="Original width"
                    className="h-11 w-full rounded-[11px] border border-[var(--border)] bg-[var(--bg-secondary)] px-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-blue)] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {activeTab === "frames" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="frame-time" className="text-[13px] font-medium text-[var(--text-secondary)]">
                    Timestamp ({formatDuration(frameTime)}
                    {frameDuration > 0 ? ` / ${formatDuration(frameDuration)}` : ""})
                  </label>
                  <input
                    id="frame-time"
                    type="range"
                    min={0}
                    max={Math.max(1, Math.floor(frameDuration))}
                    step={0.5}
                    disabled={!selectedFile || frameDuration <= 0}
                    value={frameTime}
                    onChange={(e) => setFrameTime(Number(e.target.value))}
                    className="h-11 w-full accent-[var(--accent-blue)] disabled:opacity-40"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="frame-format" className="text-[13px] font-medium text-[var(--text-secondary)]">
                    Image format
                  </label>
                  <select
                    id="frame-format"
                    value={frameFormat}
                    onChange={(e) => setFrameFormat(e.target.value as typeof frameFormat)}
                    className="h-11 w-full rounded-[11px] border border-[var(--border)] bg-[var(--bg-secondary)] px-3 text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-blue)] focus:outline-none"
                  >
                    <option value="png">PNG (lossless)</option>
                    <option value="jpg">JPG (universal)</option>
                    <option value="webp">WebP (compact)</option>
                  </select>
                </div>
              </div>
            )}

            {utilLoading && (
              <div className="space-y-2" aria-live="polite">
                <div className="flex items-center justify-between text-[12px] text-[var(--text-secondary)]">
                  <span>{utilStage || "Processing locally…"}</span>
                  {utilProgress > 0 && <span className="tabular-nums font-medium">{utilProgress}%</span>}
                </div>
                {utilProgress > 0 && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-secondary)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent-blue)] transition-all duration-150"
                      style={{ width: `${utilProgress}%` }}
                    />
                  </div>
                )}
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
                onClick={runLocalUtility}
              >
                {activeTab === "audio"
                  ? `Convert to ${audioFormat.toUpperCase()}`
                  : activeTab === "image"
                  ? `Convert to ${imageFormat.toUpperCase()}`
                  : activeTab === "frames"
                  ? `Capture ${frameFormat.toUpperCase()} frame`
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
                      <dt className="text-[12px] text-[var(--text-muted)]">Format</dt>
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
                  {report.bitrateBps !== undefined && (
                    <div>
                      <dt className="text-[12px] text-[var(--text-muted)]">Avg bitrate</dt>
                      <dd className="tabular-nums mt-0.5 text-[14px] font-medium text-[var(--text-primary)]">
                        {Math.round(report.bitrateBps / 1000)} kbps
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
