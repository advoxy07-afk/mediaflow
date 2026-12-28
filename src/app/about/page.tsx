import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/Primitives";

export const metadata: Metadata = {
  title: "About — MEDIAFLOW",
  description: "The vision, principles, and architecture behind MEDIAFLOW.",
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-[780px] px-5 py-12 sm:px-6 sm:py-16">
      <div className="space-y-4">
        <p className="text-[12px] font-medium tracking-[0.12em] text-[var(--accent-blue)]">
          ABOUT MEDIAFLOW
        </p>
        <h1 className="text-[32px] leading-tight font-semibold tracking-[-0.03em] text-[var(--text-primary)] sm:text-[40px]">
          One calm place for media you are authorized to save.
        </h1>
        <p className="text-[16px] leading-relaxed text-[var(--text-secondary)]">
          MEDIAFLOW was designed to replace cluttered, ad-heavy downloader sites
          with a focused, trustworthy utility engineered to modern software standards.
        </p>
      </div>

      <div className="mt-10 space-y-6">
        <Card className="space-y-4 p-6 sm:p-7">
          <h2 className="text-[18px] font-semibold text-[var(--text-primary)]">
            Core principles
          </h2>
          <ul className="space-y-2.5 text-[14px] leading-relaxed text-[var(--text-secondary)]">
            <li>• Free to use, ad-free, and free of pop-ups or deceptive download buttons.</li>
            <li>• No forced registration, no social-media passwords, and no session cookies.</li>
            <li>• Honest metadata and format discovery—unavailable resolutions are never invented.</li>
            <li>• Transparent technical limits, clear error messages, and real server-side processing.</li>
            <li>• Strict compliance: no DRM circumvention, login bypasses, or private account scraping.</li>
          </ul>
        </Card>

        <Card className="space-y-3 p-6 sm:p-7">
          <h2 className="text-[18px] font-semibold text-[var(--text-primary)]">
            Architecture
          </h2>
          <p className="text-[14px] leading-relaxed text-[var(--text-secondary)]">
            Built with Next.js App Router, React, TypeScript, Tailwind CSS, Framer Motion,
            Lucide icons, and Zod validation. Platform integrations live inside isolated
            service modules (<code className="rounded bg-[var(--bg-secondary)] px-1.5 py-0.5 text-[12px]">youtube.service</code>,{" "}
            <code className="rounded bg-[var(--bg-secondary)] px-1.5 py-0.5 text-[12px]">instagram.service</code>),
            paired with a real FFmpeg/ffprobe utility pipeline for user-owned media conversion.
          </p>
          <div className="pt-2">
            <Link
              href="/platforms"
              className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[var(--accent-blue)] hover:underline"
            >
              Inspect live platform capabilities
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </Card>

        <Card className="space-y-3 p-6 sm:p-7">
          <h2 className="text-[18px] font-semibold text-[var(--text-primary)]">
            Non-affiliation notice
          </h2>
          <p className="text-[14px] leading-relaxed text-[var(--text-secondary)]">
            MEDIAFLOW is an independent software project. It is not affiliated with,
            endorsed by, or officially connected to YouTube, Google, Instagram, or Meta.
            All trademarks belong to their respective owners.
          </p>
        </Card>
      </div>
    </div>
  );
}
