import type { HistoryEntry } from "./types";

const STORAGE_KEY = "mediaflow.history.v1";
const MAX_ENTRIES = 100;

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function loadHistory(): HistoryEntry[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is HistoryEntry =>
        typeof item === "object" &&
        item !== null &&
        typeof item.id === "string" &&
        typeof item.title === "string" &&
        (item.platform === "youtube" ||
          item.platform === "instagram" ||
          item.platform === "direct") &&
        typeof item.sourceUrl === "string" &&
        typeof item.savedAt === "string"
    );
  } catch {
    return [];
  }
}

export function saveHistory(entries: HistoryEntry[]): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)));
    window.dispatchEvent(new Event("mediaflow:history-updated"));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function addHistoryEntry(entry: Omit<HistoryEntry, "id" | "savedAt">): HistoryEntry[] {
  const existing = loadHistory();
  const next: HistoryEntry = {
    ...entry,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    savedAt: new Date().toISOString(),
  };
  const updated = [next, ...existing].slice(0, MAX_ENTRIES);
  saveHistory(updated);
  return updated;
}

export function removeHistoryEntry(id: string): HistoryEntry[] {
  const updated = loadHistory().filter((entry) => entry.id !== id);
  saveHistory(updated);
  return updated;
}

export function clearHistory(): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new Event("mediaflow:history-updated"));
  } catch {
    // Ignore
  }
}
