import React from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/ui/Icons";

export function Footer() {
  return (
    <footer className="mt-24 border-t border-[var(--border)] bg-[var(--bg-secondary)] pb-24 md:pb-0">
      <div className="mx-auto max-w-[1120px] px-5 py-12 sm:px-6">
        <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm space-y-3">
            <BrandLogo size={22} />
            <p className="text-[14px] leading-relaxed text-[var(--text-secondary)]">
              A calm, ad-free media utility built for retrieving and processing
              media you are authorized to save. No accounts, no tracking pixels,
              no deceptive buttons.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 sm:gap-12">
            <div className="space-y-3">
              <h2 className="text-[13px] font-medium text-[var(--text-primary)]">
                Product
              </h2>
              <ul className="space-y-2 text-[14px] text-[var(--text-secondary)]">
                <li>
                  <Link href="/" className="transition-colors hover:text-[var(--text-primary)]">
                    Downloader
                  </Link>
                </li>
                <li>
                  <Link href="/utilities" className="transition-colors hover:text-[var(--text-primary)]">
                    Utilities
                  </Link>
                </li>
                <li>
                  <Link href="/platforms" className="transition-colors hover:text-[var(--text-primary)]">
                    Supported Platforms
                  </Link>
                </li>
                <li>
                  <Link href="/history" className="transition-colors hover:text-[var(--text-primary)]">
                    Download History
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h2 className="text-[13px] font-medium text-[var(--text-primary)]">
                Legal
              </h2>
              <ul className="space-y-2 text-[14px] text-[var(--text-secondary)]">
                <li>
                  <Link href="/privacy" className="transition-colors hover:text-[var(--text-primary)]">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="transition-colors hover:text-[var(--text-primary)]">
                    Terms of Use
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h2 className="text-[13px] font-medium text-[var(--text-primary)]">
                Company
              </h2>
              <ul className="space-y-2 text-[14px] text-[var(--text-secondary)]">
                <li>
                  <Link href="/about" className="transition-colors hover:text-[var(--text-primary)]">
                    About
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="transition-colors hover:text-[var(--text-primary)]">
                    Contact
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-[var(--border)] pt-6 text-[13px] text-[var(--text-muted)] sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} MEDIAFLOW. Free and ad-free.</p>
          <p>
            Not affiliated with YouTube, Google, Instagram, or Meta.
          </p>
        </div>
      </div>
    </footer>
  );
}
