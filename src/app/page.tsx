import React from "react";
import { DownloaderWorkbench } from "@/components/downloader/DownloaderWorkbench";
import {
  FaqSection,
  FeaturesSection,
  HowItWorksSection,
  PlatformsPreviewSection,
} from "@/components/sections/HomeSections";

export default function HomePage() {
  return (
    <div className="pb-12">
      {/* Hero & central downloader workbench */}
      <section className="mx-auto max-w-[1040px] px-5 pt-16 text-center sm:px-6 sm:pt-24">
        <p className="text-[12px] font-medium tracking-[0.14em] text-[var(--accent-blue)]">
          YOUR MEDIA. YOUR CONTROL.
        </p>

        <h1 className="mx-auto mt-4 max-w-[780px] text-[clamp(2.25rem,5vw,3.75rem)] leading-[1.08] font-semibold tracking-[-0.035em] text-[var(--text-primary)]">
          Everything you want to save.
          <br />
          One beautiful place.
        </h1>

        <p className="mx-auto mt-5 max-w-[560px] text-[16px] leading-relaxed text-[var(--text-secondary)] sm:text-[17px]">
          A thoughtfully designed media utility for retrieving and saving media
          you have permission to download.
        </p>

        <div className="mt-10">
          <DownloaderWorkbench />
        </div>
      </section>

      <HowItWorksSection />
      <FeaturesSection />
      <PlatformsPreviewSection />
      <FaqSection />
    </div>
  );
}
