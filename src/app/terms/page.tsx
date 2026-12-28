import React from "react";
import type { Metadata } from "next";
import { Card } from "@/components/ui/Primitives";

export const metadata: Metadata = {
  title: "Terms of Use — MEDIAFLOW",
  description: "Authorized use, copyright responsibilities, platform restrictions, and service limitations for MEDIAFLOW.",
};

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-[780px] px-5 py-12 sm:px-6 sm:py-16">
      <div className="space-y-3">
        <p className="text-[12px] font-medium tracking-[0.12em] text-[var(--accent-blue)]">
          LEGAL
        </p>
        <h1 className="text-[32px] leading-tight font-semibold tracking-[-0.03em] text-[var(--text-primary)] sm:text-[38px]">
          Terms of Use
        </h1>
        <p className="text-[14px] text-[var(--text-muted)]">
          Last updated: December 2026
        </p>
      </div>

      <div className="mt-8 space-y-5 text-[14px] leading-relaxed text-[var(--text-secondary)]">
        <Card className="space-y-2.5 p-6">
          <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
            1. Authorized use & copyright responsibility
          </h2>
          <p>
            MEDIAFLOW is intended strictly for retrieving, inspecting, and converting media
            that you own, created, hold a license to save, or are explicitly authorized to
            download under applicable law and the source platform’s terms. You remain solely
            responsible for ensuring you have the necessary rights to any media you process.
          </p>
        </Card>

        <Card className="space-y-2.5 p-6">
          <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
            2. Prohibited conduct
          </h2>
          <p>You may not use MEDIAFLOW to:</p>
          <ul className="space-y-1.5 pl-4">
            <li>• Circumvent DRM, paywalls, authentication walls, or technical access controls.</li>
            <li>• Access private accounts, protected content, or non-public personal data.</li>
            <li>• Probe internal networks, abuse rate limits, or submit malicious payloads.</li>
            <li>• Infringe copyright, trademark, or privacy rights of any creator or platform.</li>
          </ul>
        </Card>

        <Card className="space-y-2.5 p-6">
          <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
            3. Service availability & technical limitations
          </h2>
          <p>
            Third-party platforms frequently change APIs and access rules. MEDIAFLOW is
            provided “as is” without guarantees of continuous availability or unrestricted
            format access. Processing is subject to published file-size, timeout, and
            rate-limit constraints listed on the Supported Platforms page.
          </p>
        </Card>

        <Card className="space-y-2.5 p-6">
          <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
            4. Trademarks & independence
          </h2>
          <p>
            MEDIAFLOW is not affiliated with YouTube, Google, Instagram, or Meta. All product
            names and marks remain the property of their respective owners.
          </p>
        </Card>
      </div>
    </div>
  );
}
