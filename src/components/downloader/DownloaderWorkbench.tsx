"use client";

import React, { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, ArrowRight, ClipboardPaste, Link2, X } from "lucide-react";
import { PlatformIcon } from "@/components/ui/Icons";
import { Button, Card, Skeleton } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { addHistoryEntry } from "@/lib/history";
import type { InspectedMedia } from "@/lib/types";
import { MediaPreviewCard } from "./MediaPreviewCard";

function detectClientPlatform(input: string): "youtube" | "instagram" | "direct" | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    if (
      host === "youtube.com" ||
      host === "www.youtube.com" ||
      host === "m.youtube.com" ||
      host === "music.youtube.com" ||
      host === "youtu.be" ||
      host === "www.youtu.be"
    ) {
      return "youtube";
    }
    if (
      host === "instagram.com" ||
      host === "www.instagram.com" ||
      host === "m.instagram.com"
    ) {
      return "instagram";
    }
    const ext = parsed.pathname.split(".").pop()?.toLowerCase() ?? "";
    if (
      parsed.pathname.includes(".") &&
      ["mp4", "webm", "mov", "mp3", "m4a", "wav", "ogg", "flac", "jpg", "jpeg", "png", "webp", "gif"].includes(ext)
    ) {
      return "direct";
    }
    return null;
  } catch {
    return null;
  }
}

export function DownloaderWorkbench() {
  const { notify } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [url, setUrl] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [stageLabel, setStageLabel] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [result, setResult] = useState<InspectedMedia | null>(null);

  const detectedPlatform = useMemo(() => detectClientPlatform(url), [url]);

  async function handlePaste() {
    try {
      if (!navigator.clipboard?.readText) {
        notify("Clipboard access is unavailable in this browser. Paste manually with Ctrl+V / Cmd+V.", "info");
        inputRef.current?.focus();
        return;
      }
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        notify("Your clipboard is empty.", "info");
        return;
      }
      setUrl(text);
      setErrorMsg("");
      if (status === "error") setStatus("idle");
      inputRef.current?.focus();
      notify("Pasted link from clipboard", "success");
    } catch {
      notify("Clipboard permission was denied. Please paste manually.", "error");
      inputRef.current?.focus();
    }
  }

  function handleClear() {
    abortRef.current?.abort();
    setUrl("");
    setErrorMsg("");
    setResult(null);
    setStatus("idle");
    setStageLabel("");
    inputRef.current?.focus();
  }

  async function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) {
      setStatus("error");
      setErrorMsg("Please paste a YouTube or Instagram link to continue.");
      inputRef.current?.focus();
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setResult(null);
    setErrorMsg("");
    setStatus("loading");
    setStageLabel(
      detectedPlatform
        ? `Retrieving metadata from ${detectedPlatform === "youtube" ? "YouTube" : "Instagram"}…`
        : "Validating link and checking platform…"
    );

    try {
      const res = await fetch("/api/media/inspect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: trimmed }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        setStatus("error");
        setErrorMsg(
          data?.error?.message ||
            (res.status === 403
              ? "Access to the media endpoint was blocked (HTTP 403)."
              : res.status >= 500
              ? `The server returned an error (HTTP ${res.status}). Please retry shortly.`
              : `We couldn't access this media (HTTP ${res.status}). The content may be restricted or unsupported.`)
        );
        return;
      }
      if (!data) {
        setStatus("error");
        setErrorMsg("Received an unexpected response from the server. Please retry.");
        return;
      }

      const inspected = data as InspectedMedia;
      setResult(inspected);
      setStatus("ready");
      setStageLabel("Ready");

      addHistoryEntry({
        title: inspected.title,
        platform: inspected.platform,
        sourceUrl: inspected.normalizedUrl,
        thumbnailUrl: inspected.thumbnailUrl,
        format: inspected.options[0]?.format ?? "URL",
        qualityLabel: inspected.options[0]?.qualityLabel ?? "Inspected",
        status: "inspected",
      });
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setStatus("error");
      setErrorMsg("Network error while contacting MEDIAFLOW. Please check your connection and retry.");
    }
  }

  return (
    <div className="w-full">
      <form onSubmit={handleSubmit} noValidate className="mx-auto w-full max-w-[760px]">
        <div
          className={`flex flex-col gap-2 rounded-[20px] border bg-[var(--surface)] p-2 shadow-[var(--shadow-input)] transition-colors duration-200 sm:flex-row sm:items-center sm:p-2 ${
            status === "error"
              ? "border-[var(--error)]/55"
              : "border-[var(--border-strong)] focus-within:border-[var(--accent-blue)]/70"
          }`}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2 px-1.5 sm:gap-2.5 sm:px-2.5">
            <span
              aria-hidden="true"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] border transition-colors ${
                detectedPlatform
                  ? "border-[var(--accent-blue)]/30 bg-[var(--accent-blue-soft)] text-[var(--accent-blue)]"
                  : "border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--text-muted)]"
              }`}
            >
              {detectedPlatform ? (
                <PlatformIcon platform={detectedPlatform} className="h-[18px] w-[18px]" />
              ) : (
                <Link2 className="h-[18px] w-[18px]" strokeWidth={1.75} />
              )}
            </span>

            <label htmlFor="mediaflow-url-input" className="sr-only">
              YouTube or Instagram URL
            </label>
            <input
              ref={inputRef}
              id="mediaflow-url-input"
              type="url"
              inputMode="url"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                if (status === "error") {
                  setStatus("idle");
                  setErrorMsg("");
                }
              }}
              placeholder="Paste your YouTube or Instagram link here..."
              className="h-12 w-full min-w-0 bg-transparent text-[14px] text-[var(--text-primary)] placeholder:text-[13px] placeholder:text-[var(--text-muted)] focus:outline-none sm:text-[16px] sm:placeholder:text-[15px]"
              aria-invalid={status === "error"}
              aria-describedby={status === "error" ? "mediaflow-url-error" : undefined}
            />

            {url && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear URL"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 sm:shrink-0">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={handlePaste}
              aria-label="Paste URL from clipboard"
              className="flex-1 sm:flex-none sm:px-3.5"
            >
              <ClipboardPaste className="h-4 w-4" strokeWidth={1.75} />
              <span className="sm:hidden">Paste</span>
            </Button>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={status === "loading"}
              className="flex-[1.6] sm:flex-none sm:px-5"
            >
              {status === "loading" ? "Checking..." : "Get Media"}
              {status !== "loading" && <ArrowRight className="h-4 w-4" strokeWidth={2} />}
            </Button>
          </div>
        </div>

        {/* Live platform detection & inline error feedback */}
        <div className="mt-3 flex min-h-[24px] flex-wrap items-center justify-between gap-2 px-2 text-[13px]">
          {status === "error" ? (
            <p
              id="mediaflow-url-error"
              role="alert"
              className="flex items-center gap-1.5 text-[var(--error)]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </p>
          ) : detectedPlatform ? (
            <p className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--success)]" />
              Detected{" "}
              {detectedPlatform === "youtube"
                ? "YouTube"
                : detectedPlatform === "instagram"
                ? "Instagram"
                : "direct media"}{" "}
              link
            </p>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <PlatformIcon platform="youtube" className="h-4 w-4" />
                YouTube
              </span>
              <span className="inline-flex items-center gap-1.5">
                <PlatformIcon platform="instagram" className="h-4 w-4" />
                Instagram
              </span>
              <span className="inline-flex items-center gap-1.5">
                <PlatformIcon platform="direct" className="h-4 w-4" />
                Direct .mp4 / .mp3 / images
              </span>
            </div>
          )}
        </div>
      </form>

      {/* Genuine loading skeleton while backend inspects */}
      <AnimatePresence mode="wait">
        {status === "loading" && (
          <motion.div
            key="loading"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            aria-live="polite"
            className="mx-auto mt-6 w-full max-w-[920px]"
          >
            <Card className="p-5 sm:p-7">
              <div className="mb-4 flex items-center gap-2.5 text-[14px] text-[var(--text-secondary)]">
                <span
                  aria-hidden="true"
                  className="h-4 w-4 rounded-full border-2 border-[var(--accent-blue)] border-t-transparent animate-spin"
                />
                <span>{stageLabel}</span>
              </div>
              <div className="grid gap-6 md:grid-cols-[320px_1fr]">
                <div className="space-y-3">
                  <Skeleton className="aspect-video w-full" />
                  <Skeleton className="h-5 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
                <div className="space-y-2.5">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              </div>
            </Card>
          </motion.div>
        )}

        {status === "ready" && result && (
          <MediaPreviewCard key={result.normalizedUrl} media={result} onReset={handleClear} />
        )}
      </AnimatePresence>
    </div>
  );
}
