"use client";

import React from "react";
import { motion } from "framer-motion";
import { Check, FileJson, Film, Image as ImageIcon, Music } from "lucide-react";
import { formatBytes } from "@/lib/format";
import type { MediaOption } from "@/lib/types";

const KIND_ICONS = {
  video: Film,
  audio: Music,
  image: ImageIcon,
  metadata: FileJson,
} as const;

const KIND_LABELS = {
  video: "Video",
  audio: "Audio",
  image: "Image",
  metadata: "Metadata",
} as const;

export function QualitySelector({
  options,
  selectedId,
  onSelect,
  disabled,
}: {
  options: MediaOption[];
  selectedId: string;
  onSelect: (id: string) => void;
  disabled?: boolean;
}) {
  if (options.length === 0) {
    return (
      <p className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-secondary)] px-4 py-3 text-[14px] text-[var(--text-secondary)]">
        No exportable options were returned by the source for this link.
      </p>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label="Available formats and quality options"
      className="grid gap-2"
    >
      {options.map((opt) => {
        const isSelected = opt.id === selectedId;
        const Icon = KIND_ICONS[opt.kind];
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={isSelected}
            disabled={disabled || !opt.available}
            onClick={() => onSelect(opt.id)}
            className={`group relative flex w-full cursor-pointer items-center justify-between gap-3 rounded-[13px] border px-4 py-3 text-left transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${
              isSelected
                ? "border-[var(--accent-blue)]/60 bg-[var(--accent-blue-soft)]"
                : "border-[var(--border)] bg-[var(--bg-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)]"
            }`}
          >
            <div className="flex min-w-0 items-center gap-3">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border transition-colors ${
                  isSelected
                    ? "border-[var(--accent-blue)]/30 bg-[var(--accent-blue)]/15 text-[var(--accent-blue)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)]"
                }`}
              >
                <Icon className="h-4 w-4" strokeWidth={1.75} />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="truncate text-[14px] font-medium text-[var(--text-primary)]">
                    {opt.qualityLabel}
                  </span>
                  <span className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                    {opt.format}
                  </span>
                  <span className="text-[12px] text-[var(--text-muted)]">
                    {KIND_LABELS[opt.kind]}
                  </span>
                </div>
                <p className="truncate text-[12px] text-[var(--text-secondary)]">
                  {opt.label}
                  {opt.sizeBytes ? (
                    <span className="tabular-nums text-[var(--text-muted)]">
                      {" · "}
                      {formatBytes(opt.sizeBytes)}
                    </span>
                  ) : null}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {isSelected ? (
                <motion.span
                  initial={{ scale: 0.7, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent-blue)] text-[#090A0D]"
                >
                  <Check className="h-3 w-3" strokeWidth={3} />
                </motion.span>
              ) : (
                <span className="h-5 w-5 rounded-full border border-[var(--border-strong)] transition-colors group-hover:border-[var(--text-muted)]" />
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
