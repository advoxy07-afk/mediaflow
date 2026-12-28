import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Mail, ShieldAlert, Wrench } from "lucide-react";
import { Card } from "@/components/ui/Primitives";

export const metadata: Metadata = {
  title: "Contact — MEDIAFLOW",
  description: "Report bugs, ask questions about platform support, or review privacy and security disclosures.",
};

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-[780px] px-5 py-12 sm:px-6 sm:py-16">
      <div className="space-y-3">
        <p className="text-[12px] font-medium tracking-[0.12em] text-[var(--accent-blue)]">
          SUPPORT
        </p>
        <h1 className="text-[32px] leading-tight font-semibold tracking-[-0.03em] text-[var(--text-primary)] sm:text-[38px]">
          Contact & feedback
        </h1>
        <p className="text-[15px] leading-relaxed text-[var(--text-secondary)]">
          Because MEDIAFLOW is self-hostable and runs without tracking accounts,
          operational inquiries are best directed to the instance administrator or repository maintainer.
        </p>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <Card className="space-y-2.5 p-6">
          <span className="flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--accent-blue)]">
            <Wrench className="h-4 w-4" />
          </span>
          <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
            Integration issues
          </h2>
          <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
            Check live FFmpeg, token, and rate-limit status on the Platforms page before reporting a failed link.
          </p>
          <Link
            href="/platforms"
            className="inline-flex items-center gap-1 pt-1 text-[13px] font-medium text-[var(--accent-blue)] hover:underline"
          >
            View capabilities
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Card>

        <Card className="space-y-2.5 p-6">
          <span className="flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--accent-blue)]">
            <ShieldAlert className="h-4 w-4" />
          </span>
          <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
            Security & rights inquiries
          </h2>
          <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
            Never include passwords, API keys, or session cookies in bug reports. Review our data handling in Privacy Policy.
          </p>
          <Link
            href="/privacy"
            className="inline-flex items-center gap-1 pt-1 text-[13px] font-medium text-[var(--accent-blue)] hover:underline"
          >
            Read Privacy Policy
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Card>
      </div>

      <Card className="mt-4 flex flex-col gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent-blue)]" />
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Self-hosted instance contact
            </h2>
            <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
              Configure your support email or GitHub issue tracker URL when deploying MEDIAFLOW.
            </p>
          </div>
        </div>
        <Link
          href="/about"
          className="inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-[var(--accent-blue)] hover:underline"
        >
          About MEDIAFLOW
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </Card>
    </div>
  );
}
