"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, History, Search, Trash2 } from "lucide-react";
import { PlatformIcon } from "@/components/ui/Icons";
import { Badge, Button, Card } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { buildThumbnailProxyUrl, formatBytes, formatRelativeDate } from "@/lib/format";
import { clearHistory, loadHistory, removeHistoryEntry } from "@/lib/history";
import type { HistoryEntry, Platform } from "@/lib/types";

export default function HistoryPage() {
  const { notify } = useToast();
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [query, setQuery] = useState("");
  const [platformFilter, setPlatformFilter] = useState<"all" | Platform>("all");

  useEffect(() => {
    const sync = () => setEntries(loadHistory());
    sync();
    window.addEventListener("mediaflow:history-updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("mediaflow:history-updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((item) => {
      if (platformFilter !== "all" && item.platform !== platformFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.sourceUrl.toLowerCase().includes(q) ||
        item.format.toLowerCase().includes(q)
      );
    });
  }, [entries, query, platformFilter]);

  function handleRemove(id: string) {
    setEntries(removeHistoryEntry(id));
    notify("Removed item from history", "info");
  }

  function handleClearAll() {
    clearHistory();
    setEntries([]);
    notify("Cleared local history", "success");
  }

  return (
    <div className="mx-auto max-w-[1000px] px-5 py-12 sm:px-6 sm:py-16">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <h1 className="text-[32px] leading-tight font-semibold tracking-[-0.03em] text-[var(--text-primary)] sm:text-[38px]">
            History
          </h1>
          <p className="text-[15px] text-[var(--text-secondary)]">
            Stored strictly on this device in browser local storage. Nothing is synced to a server.
          </p>
        </div>

        {entries.length > 0 && (
          <Button variant="danger" size="sm" onClick={handleClearAll}>
            <Trash2 className="h-3.5 w-3.5" />
            Clear history
          </Button>
        )}
      </div>

      {entries.length > 0 && (
        <div className="mb-6 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <label htmlFor="history-search" className="sr-only">
              Search history
            </label>
            <input
              id="history-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search titles, URLs, or formats..."
              className="h-11 w-full rounded-[12px] border border-[var(--border)] bg-[var(--surface)] pr-4 pl-10 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-blue)] focus:outline-none"
            />
          </div>
          <div className="flex gap-1.5 rounded-[12px] border border-[var(--border)] bg-[var(--bg-secondary)] p-1">
            {(["all", "youtube", "instagram", "direct"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPlatformFilter(p)}
                className={`cursor-pointer rounded-[9px] px-3.5 py-1.5 text-[13px] font-medium capitalize transition-colors ${
                  platformFilter === p
                    ? "bg-[var(--surface)] text-[var(--text-primary)] shadow-[var(--shadow-sm)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      )}

      {entries.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-4 px-6 py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-[14px] border border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--text-muted)]">
            <History className="h-5 w-5" />
          </span>
          <div className="space-y-1">
            <h2 className="text-[17px] font-medium text-[var(--text-primary)]">
              No local history yet
            </h2>
            <p className="max-w-sm text-[14px] text-[var(--text-secondary)]">
              Links you inspect or export will appear here for quick access.
            </p>
          </div>
          <Link href="/">
            <Button variant="primary" size="md">
              Inspect a link
            </Button>
          </Link>
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="p-8 text-center text-[14px] text-[var(--text-secondary)]">
          No history items match your current filter.
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const thumb = buildThumbnailProxyUrl(item.thumbnailUrl);
            const tone =
              item.status === "completed"
                ? "success"
                : item.status === "failed"
                ? "error"
                : "neutral";
            return (
              <Card
                key={item.id}
                className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-4">
                  <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--bg-secondary)]">
                    {thumb ? (
                      <img src={thumb} alt={item.title} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                        <PlatformIcon platform={item.platform} className="h-5 w-5" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <p className="truncate text-[15px] font-medium text-[var(--text-primary)]">
                      {item.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1 capitalize">
                        <PlatformIcon platform={item.platform} className="h-3.5 w-3.5" />
                        {item.platform}
                      </span>
                      <span>{item.format}</span>
                      <span>{item.qualityLabel}</span>
                      {item.sizeBytes ? (
                        <span className="tabular-nums">{formatBytes(item.sizeBytes)}</span>
                      ) : null}
                      <span className="text-[var(--text-muted)]">
                        {formatRelativeDate(item.savedAt)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                  <Badge tone={tone} className="capitalize">
                    {item.status}
                  </Badge>
                  <div className="flex items-center gap-1.5">
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Open source link for ${item.title}`}
                      className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    >
                      <ArrowUpRight className="h-4 w-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => handleRemove(item.id)}
                      aria-label={`Remove ${item.title} from history`}
                      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--text-muted)] transition-colors hover:border-[var(--error)]/40 hover:text-[var(--error)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
