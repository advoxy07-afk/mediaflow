import React from "react";

export function BrandLogo({ size = 24 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1"
          y="1"
          width="26"
          height="26"
          rx="7"
          fill="var(--surface)"
          stroke="var(--border-strong)"
          strokeWidth="1.25"
        />
        <path
          d="M7.5 17.5C10.5 17.5 11.5 10.5 14.5 10.5C17.5 10.5 18 14.5 20.5 14.5"
          stroke="var(--accent-blue)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M7.5 13.5C10 13.5 10.8 18 14 18C17.2 18 18.2 11 20.5 11"
          stroke="var(--text-primary)"
          strokeOpacity="0.88"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
      <span className="text-[15px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
        MEDIAFLOW
      </span>
    </span>
  );
}

export function PlatformIcon({
  platform,
  className = "w-4 h-4",
}: {
  platform: "youtube" | "instagram" | "direct";
  className?: string;
}) {
  if (platform === "direct") {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
        <path
          d="M10 13a5 5 0 0 0 7.54.54l2.92-2.92a5 5 0 0 0-7.07-7.07l-1.72 1.71"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <path
          d="M14 11a5 5 0 0 0-7.54-.54l-2.92 2.92a5 5 0 0 0 7.07 7.07l1.71-1.71"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (platform === "youtube") {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <rect
          x="2"
          y="5"
          width="20"
          height="14"
          rx="4.2"
          stroke="currentColor"
          strokeWidth="1.75"
        />
        <path
          d="M10.2 9.4L15.1 12L10.2 14.6V9.4Z"
          fill="currentColor"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="3"
        y="3"
        width="18"
        height="18"
        rx="5"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.75" />
      <circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" />
    </svg>
  );
}
