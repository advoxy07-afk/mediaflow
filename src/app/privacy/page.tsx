import React from "react";
import type { Metadata } from "next";
import { Card } from "@/components/ui/Primitives";

export const metadata: Metadata = {
  title: "Privacy Policy — MEDIAFLOW",
  description: "How MEDIAFLOW handles URL requests, temporary processing files, and local browser history.",
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-[780px] px-5 py-12 sm:px-6 sm:py-16">
      <div className="space-y-3">
        <p className="text-[12px] font-medium tracking-[0.12em] text-[var(--accent-blue)]">
          LEGAL
        </p>
        <h1 className="text-[32px] leading-tight font-semibold tracking-[-0.03em] text-[var(--text-primary)] sm:text-[38px]">
          Privacy Policy
        </h1>
        <p className="text-[14px] text-[var(--text-muted)]">
          Last updated: December 2026
        </p>
      </div>

      <div className="mt-8 space-y-5 text-[14px] leading-relaxed text-[var(--text-secondary)]">
        <Card className="space-y-2.5 p-6">
          <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
            1. Data processed when you submit a request
          </h2>
          <p>
            When you submit a URL to MEDIAFLOW, the server validates and normalizes the URL
            and forwards a request to the relevant public integration (such as YouTube’s
            oEmbed endpoint or, if configured by the server administrator, YouTube Data API v3
            or Meta oEmbed). MEDIAFLOW does not require accounts, passwords, or social-media
            session cookies.
          </p>
          <p>
            For abuse prevention and rate limiting, the server temporarily tracks request
            counts per client IP address in memory. These counters expire automatically after
            the configured rate-limit window.
          </p>
        </Card>

        <Card className="space-y-2.5 p-6">
          <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
            2. Temporary files & retention
          </h2>
          <p>
            When you export artwork, metadata, or a permitted media file, MEDIAFLOW writes a
            transient file to isolated temporary storage solely to serve your download.
            Temporary files are automatically deleted after the retention TTL (15 minutes by
            default). Files uploaded to the Utilities converter are deleted immediately after
            conversion or inspection completes.
          </p>
        </Card>

        <Card className="space-y-2.5 p-6">
          <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
            3. Local browser history & theme preference
          </h2>
          <p>
            Your inspection and download history (<code className="rounded bg-[var(--bg-secondary)] px-1.5 py-0.5 text-[12px]">mediaflow.history.v1</code>)
            and theme preference (<code className="rounded bg-[var(--bg-secondary)] px-1.5 py-0.5 text-[12px]">mediaflow.theme</code>)
            are stored exclusively inside your browser’s <code className="rounded bg-[var(--bg-secondary)] px-1.5 py-0.5 text-[12px]">localStorage</code>.
            They are never uploaded to MEDIAFLOW. You can remove individual entries or clear
            your entire history at any time from the History page.
          </p>
        </Card>

        <Card className="space-y-2.5 p-6">
          <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
            4. Third-party services & analytics
          </h2>
          <p>
            MEDIAFLOW loads no advertising networks, pop-up scripts, or third-party tracking
            pixels. Thumbnail previews are proxied through MEDIAFLOW’s allowlisted server
            endpoint so your browser avoids unnecessary direct requests to external CDNs when
            possible.
          </p>
        </Card>
      </div>
    </div>
  );
}
