import type { InspectedMedia } from "@/lib/types";
import type { ParsedPlatformUrl, PlatformAdapter } from "./adapters/adapter.types";

interface CacheEntry {
  data: InspectedMedia;
  expiresAt: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const metadataCache = new Map<string, CacheEntry>();

export function getCachedMetadata(normalizedUrl: string): InspectedMedia | null {
  const entry = metadataCache.get(normalizedUrl);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    metadataCache.delete(normalizedUrl);
    return null;
  }
  return { ...entry.data, cached: true };
}

export function setCachedMetadata(normalizedUrl: string, data: InspectedMedia): void {
  if (metadataCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = metadataCache.keys().next().value;
    if (oldestKey) metadataCache.delete(oldestKey);
  }
  metadataCache.set(normalizedUrl, {
    data: { ...data, cached: false },
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

export function clearMetadataCache(): void {
  metadataCache.clear();
}

export async function retrieveMetadata(
  parsed: ParsedPlatformUrl,
  adapter: PlatformAdapter,
  options?: { bypassCache?: boolean }
): Promise<InspectedMedia> {
  if (!options?.bypassCache) {
    const cached = getCachedMetadata(parsed.normalizedUrl);
    if (cached) return cached;
  }
  const fresh = await adapter.inspect(parsed);
  // Don't long-cache url_only fallback results
  if (fresh.source !== "url_only") {
    setCachedMetadata(parsed.normalizedUrl, fresh);
  }
  return fresh;
}
