"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  ChevronDown,
  FileAudio,
  Lock,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Zap,
} from "lucide-react";
import { PlatformIcon } from "@/components/ui/Icons";

const STEPS = [
  {
    number: "1",
    title: "Paste your media URL",
    description:
      "Drop in a YouTube video, Short, or public Instagram link. MEDIAFLOW validates the address and detects the platform automatically.",
  },
  {
    number: "2",
    title: "Preview verified details",
    description:
      "Inspect real source metadata, verified thumbnail resolutions, and only the export formats genuinely confirmed by the backend.",
  },
  {
    number: "3",
    title: "Download or convert",
    description:
      "Save supported artwork and exports directly, or bring your own files into Utilities for local FFmpeg audio and image conversion.",
  },
];

const FEATURES = [
  {
    icon: SlidersHorizontal,
    title: "Verified quality selection",
    description:
      "Every listed resolution and byte size comes directly from source inspection. Unavailable options are never fabricated.",
  },
  {
    icon: FileAudio,
    title: "Multiple media formats",
    description:
      "Export artwork in JPG, PNG, or WebP, save structured JSON metadata, and convert user-owned audio to MP3, M4A, WAV, OGG, or FLAC.",
  },
  {
    icon: Zap,
    title: "Fast, calm processing",
    description:
      "Short-lived caching, abortable requests, strict timeouts, and automatic temporary-file cleanup keep responses responsive.",
  },
  {
    icon: Lock,
    title: "Privacy-conscious by design",
    description:
      "No accounts, no cookies, no third-party ad networks. Download history lives solely inside your browser’s local storage.",
  },
  {
    icon: ShieldCheck,
    title: "Strictly ad-free & compliant",
    description:
      "Zero pop-ups, zero fake download buttons, and zero DRM or login bypasses. Platform limits are explained plainly.",
  },
  {
    icon: Smartphone,
    title: "Built for mobile & desktop",
    description:
      "Designed from the ground up with safe-area padding, touch-friendly controls, and crisp Dark Titanium and Light themes.",
  },
];

const FAQS = [
  {
    q: "Is MEDIAFLOW completely free and ad-free?",
    a: "Yes. There are no pop-up advertisements, no forced subscriptions, no account walls, and no hidden premium tiers. Your browser stays clean.",
  },
  {
    q: "Why don't all YouTube videos show direct MP4 video downloads?",
    a: "MEDIAFLOW does not bypass DRM, age restrictions, or platform security controls. By default, it connects to YouTube's official oEmbed API (and optionally Data API v3) and verifies every real CDN thumbnail resolution for instant JPG, PNG, and WebP downloads. Server administrators can optionally enable yt-dlp strictly for user-owned or Creative Commons media.",
  },
  {
    q: "Why does Instagram require an official Meta token for previews?",
    a: "Instagram restricts anonymous automated retrieval of Reels, posts, carousels, and profile pictures. Rather than scraping protected pages or asking for your password or session cookies, MEDIAFLOW supports Meta's official oEmbed API when META_OEMBED_TOKEN is configured, and otherwise explains how to use Meta's official data export.",
  },
  {
    q: "Can I extract audio or convert videos I already own?",
    a: "Yes. Open the Utilities page to inspect any image, audio, or video file with ffprobe, convert images between JPG, PNG, and WebP, and extract or convert audio to MP3, M4A, WAV, OGG, or FLAC using the server's real FFmpeg engine.",
  },
  {
    q: "Where is my download history stored?",
    a: "History is stored locally in your browser's localStorage. You can remove individual entries or clear your entire history at any time from the History page.",
  },
];

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-heading"
      className="mx-auto max-w-[1040px] px-5 pt-24 sm:px-6"
    >
      <div className="mb-10 max-w-xl">
        <h2
          id="how-heading"
          className="text-[28px] leading-tight font-semibold tracking-[-0.025em] text-[var(--text-primary)] sm:text-[32px]"
        >
          How it works
        </h2>
        <p className="mt-2.5 text-[15px] text-[var(--text-secondary)]">
          Three straightforward steps from link to saved file.
        </p>
      </div>

      <div className="grid gap-8 border-t border-[var(--border)] pt-8 md:grid-cols-3 md:gap-10">
        {STEPS.map((step) => (
          <div key={step.number} className="space-y-3">
            <span className="tabular-nums inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] text-[13px] font-semibold text-[var(--text-primary)]">
              {step.number}
            </span>
            <h3 className="text-[17px] font-medium tracking-[-0.01em] text-[var(--text-primary)]">
              {step.title}
            </h3>
            <p className="text-[14px] leading-relaxed text-[var(--text-secondary)]">
              {step.description}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function FeaturesSection() {
  return (
    <section
      id="features"
      aria-labelledby="features-heading"
      className="mx-auto max-w-[1040px] px-5 pt-24 sm:px-6"
    >
      <div className="mb-10 max-w-xl">
        <h2
          id="features-heading"
          className="text-[28px] leading-tight font-semibold tracking-[-0.025em] text-[var(--text-primary)] sm:text-[32px]"
        >
          Engineered with restraint
        </h2>
        <p className="mt-2.5 text-[15px] text-[var(--text-secondary)]">
          Every component is built around honest output, predictable security, and zero clutter.
        </p>
      </div>

      <div className="grid overflow-hidden rounded-[20px] border border-[var(--border)] bg-[var(--border)] gap-px sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((feature) => {
          const Icon = feature.icon;
          return (
            <div
              key={feature.title}
              className="flex flex-col gap-3 bg-[var(--bg-secondary)] p-6 sm:p-7"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--surface)] text-[var(--accent-blue)]">
                <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </span>
              <h3 className="text-[16px] font-medium tracking-[-0.01em] text-[var(--text-primary)]">
                {feature.title}
              </h3>
              <p className="text-[14px] leading-relaxed text-[var(--text-secondary)]">
                {feature.description}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function PlatformsPreviewSection() {
  return (
    <section
      id="platforms"
      aria-labelledby="platforms-heading"
      className="mx-auto max-w-[1040px] px-5 pt-24 sm:px-6"
    >
      <div className="mb-10 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-xl">
          <h2
            id="platforms-heading"
            className="text-[28px] leading-tight font-semibold tracking-[-0.025em] text-[var(--text-primary)] sm:text-[32px]"
          >
            Supported platforms
          </h2>
          <p className="mt-2.5 text-[15px] text-[var(--text-secondary)]">
            Independent service adapters keep each integration transparent, auditable, and easy to extend.
          </p>
        </div>
        <Link
          href="/platforms"
          className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[var(--accent-blue)] transition-opacity hover:opacity-80"
        >
          View live server capabilities
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col justify-between gap-5 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-6">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--text-primary)]">
                <PlatformIcon platform="youtube" className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-[17px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                  YouTube
                </h3>
                <p className="text-[13px] text-[var(--text-secondary)]">
                  Standard videos & Shorts
                </p>
              </div>
            </div>
            <p className="text-[14px] leading-relaxed text-[var(--text-secondary)]">
              Retrieves verified public metadata via official oEmbed (plus Data API v3 when keyed), probes real CDN thumbnail variants, and supports PNG/WebP conversion via FFmpeg.
            </p>
          </div>
          <p className="text-[12px] text-[var(--text-muted)]">
            Optional authorized stream adapter disabled by default.
          </p>
        </div>

        <div className="flex flex-col justify-between gap-5 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-6">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--text-primary)]">
                <PlatformIcon platform="instagram" className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-[17px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                  Instagram
                </h3>
                <p className="text-[13px] text-[var(--text-secondary)]">
                  Public Reels, posts & profiles
                </p>
              </div>
            </div>
            <p className="text-[14px] leading-relaxed text-[var(--text-secondary)]">
              Normalizes and classifies public links without collecting passwords or session cookies. Supports official Meta oEmbed metadata when an App Access Token is configured.
            </p>
          </div>
          <p className="text-[12px] text-[var(--text-muted)]">
            Private accounts and login-gated stories are never bypassed.
          </p>
        </div>
      </div>
    </section>
  );
}

export function FaqSection() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="mx-auto max-w-[780px] px-5 pt-24 sm:px-6"
    >
      <div className="mb-8 text-center">
        <h2
          id="faq-heading"
          className="text-[28px] leading-tight font-semibold tracking-[-0.025em] text-[var(--text-primary)] sm:text-[32px]"
        >
          Frequently asked questions
        </h2>
      </div>

      <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[18px] border border-[var(--border)] bg-[var(--surface)]">
        {FAQS.map((item, idx) => {
          const isOpen = openIdx === idx;
          return (
            <div key={item.q}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenIdx(isOpen ? null : idx)}
                className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[var(--surface-hover)] sm:px-6"
              >
                <span className="text-[15px] font-medium text-[var(--text-primary)]">
                  {item.q}
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-200 ${
                    isOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="overflow-hidden"
                  >
                    <p className="px-5 pb-5 text-[14px] leading-relaxed text-[var(--text-secondary)] sm:px-6">
                      {item.a}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </section>
  );
}
