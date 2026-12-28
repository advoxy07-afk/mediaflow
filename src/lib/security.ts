import dns from "node:dns/promises";
import net from "node:net";
import path from "node:path";
import { serverConfig } from "./config";
import { MediaflowError, type ApiErrorResponse } from "./types";

const IPV4_PRIVATE_RANGES: Array<[number, number]> = [
  [ip4ToInt("0.0.0.0"), ip4ToInt("0.255.255.255")],
  [ip4ToInt("10.0.0.0"), ip4ToInt("10.255.255.255")],
  [ip4ToInt("100.64.0.0"), ip4ToInt("100.127.255.255")],
  [ip4ToInt("127.0.0.0"), ip4ToInt("127.255.255.255")],
  [ip4ToInt("169.254.0.0"), ip4ToInt("169.254.255.255")],
  [ip4ToInt("172.16.0.0"), ip4ToInt("172.31.255.255")],
  [ip4ToInt("192.0.0.0"), ip4ToInt("192.0.0.255")],
  [ip4ToInt("192.0.2.0"), ip4ToInt("192.0.2.255")],
  [ip4ToInt("192.168.0.0"), ip4ToInt("192.168.255.255")],
  [ip4ToInt("198.18.0.0"), ip4ToInt("198.19.255.255")],
  [ip4ToInt("224.0.0.0"), ip4ToInt("255.255.255.255")],
];

function ip4ToInt(ip: string): number {
  const parts = ip.split(".").map((n) => Number.parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return 0;
  }
  return (((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3]) >>> 0;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();
  const version = net.isIP(normalized);
  if (version === 4) {
    const val = ip4ToInt(normalized);
    return IPV4_PRIVATE_RANGES.some(([start, end]) => val >= start && val <= end);
  }
  if (version === 6) {
    if (normalized === "::1" || normalized === "::") return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // unique local
    if (normalized.startsWith("fe80:")) return true; // link-local
    if (normalized.startsWith("ff")) return true; // multicast
    if (normalized.startsWith("::ffff:")) {
      const mapped = normalized.slice("::ffff:".length);
      if (net.isIP(mapped) === 4) return isPrivateOrReservedIp(mapped);
    }
    return false;
  }
  return true;
}

export function isAllowedThumbnailHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (serverConfig.allowedThumbnailHosts.has(host)) return true;
  return serverConfig.allowedThumbnailHostSuffixes.some(
    (suffix) => host.endsWith(suffix) && host.length > suffix.length
  );
}

export function validateSafeExternalUrl(raw: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new MediaflowError("INVALID_URL", "Please enter a valid web address.", {
      status: 400,
    });
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new MediaflowError(
      "UNSUPPORTED_PROTOCOL",
      "Only standard http and https links are supported.",
      { status: 400 }
    );
  }

  if (parsed.username || parsed.password) {
    throw new MediaflowError(
      "SUSPICIOUS_URL",
      "Links containing embedded credentials are not allowed.",
      { status: 400 }
    );
  }

  if (parsed.port && parsed.port !== "80" && parsed.port !== "443") {
    throw new MediaflowError(
      "SUSPICIOUS_URL",
      "Links targeting non-standard network ports are not allowed.",
      { status: 400 }
    );
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.includes("metadata.google")
  ) {
    throw new MediaflowError(
      "BLOCKED_HOST",
      "Internal or local network addresses are not permitted.",
      { status: 403 }
    );
  }

  if (net.isIP(host) && isPrivateOrReservedIp(host)) {
    throw new MediaflowError(
      "BLOCKED_HOST",
      "Private or reserved IP addresses are not permitted.",
      { status: 403 }
    );
  }

  return parsed;
}

export async function assertHostnameResolvesPublic(hostname: string): Promise<void> {
  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new MediaflowError(
        "BLOCKED_HOST",
        "Private or reserved IP addresses are not permitted.",
        { status: 403 }
      );
    }
    return;
  }

  let records: Array<{ address: string }>;
  try {
    records = await dns.lookup(hostname, { all: true });
  } catch {
    throw new MediaflowError(
      "DNS_LOOKUP_FAILED",
      "We couldn't reach that host right now. Please verify the link and try again.",
      { status: 502, retryable: true }
    );
  }

  if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address))) {
    throw new MediaflowError(
      "BLOCKED_HOST",
      "This address resolved to a restricted network location and was blocked.",
      { status: 403 }
    );
  }
}

export function sanitizeFilename(input: string, fallbackExt?: string): string {
  const normalized = input.replace(/\\/g, "/");
  const isTraversal =
    /(^|\/)\.\.(\/|$)/.test(normalized) || normalized.startsWith("/");
  const source =
    isTraversal || !fallbackExt ? path.basename(normalized) : normalized;

  const cleaned = source
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 96);

  const base = cleaned || "mediaflow-export";
  if (!fallbackExt) return base;

  const cleanExt = fallbackExt.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
  if (!cleanExt) return base;
  return base.toLowerCase().endsWith(`.${cleanExt}`) ? base : `${base}.${cleanExt}`;
}

export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip")?.trim() || "local-client";
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();

export function checkRateLimit(
  key: string,
  options?: { max?: number; windowMs?: number }
): { allowed: boolean; remaining: number; resetAt: number } {
  const max = options?.max ?? serverConfig.rateLimitMax;
  const windowMs = options?.windowMs ?? serverConfig.rateLimitWindowMs;
  const now = Date.now();

  if (rateBuckets.size > 5000) {
    for (const [k, b] of rateBuckets.entries()) {
      if (b.resetAt <= now) rateBuckets.delete(k);
    }
  }

  const current = rateBuckets.get(key);
  if (!current || current.resetAt <= now) {
    const next: RateBucket = { count: 1, resetAt: now + windowMs };
    rateBuckets.set(key, next);
    return { allowed: true, remaining: Math.max(0, max - 1), resetAt: next.resetAt };
  }

  current.count += 1;
  const allowed = current.count <= max;
  return {
    allowed,
    remaining: Math.max(0, max - current.count),
    resetAt: current.resetAt,
  };
}

export function enforceRateLimit(headers: Headers, scope = "default"): void {
  const ip = getClientIp(headers);
  const result = checkRateLimit(`${scope}:${ip}`);
  if (!result.allowed) {
    const retryAfterSec = Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000));
    throw new MediaflowError(
      "RATE_LIMITED",
      `Too many requests. Please wait ${retryAfterSec} seconds before trying again.`,
      { status: 429, retryable: true }
    );
  }
}

export function resetRateLimitsForTest(): void {
  rateBuckets.clear();
}

export function sanitizeError(err: unknown): { status: number; body: ApiErrorResponse } {
  if (err instanceof MediaflowError) {
    return {
      status: err.status,
      body: {
        error: {
          code: err.code,
          message: err.message,
          retryable: err.retryable,
          ...(err.details ? { details: err.details } : {}),
        },
      },
    };
  }

  return {
    status: 500,
    body: {
      error: {
        code: "INTERNAL_ERROR",
        message: "Something went wrong while processing your request. Please try again.",
        retryable: true,
      },
    },
  };
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = serverConfig.requestTimeoutMs,
  maxRedirects = 3
): Promise<Response> {
  let currentUrl = url;
  for (let redirects = 0; redirects <= maxRedirects; redirects += 1) {
    const parsed = validateSafeExternalUrl(currentUrl);
    await assertHostnameResolvesPublic(parsed.hostname);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(parsed.toString(), {
        ...init,
        redirect: "manual",
        signal: controller.signal,
      });

      if (
        response.status >= 300 &&
        response.status < 400 &&
        response.headers.get("location")
      ) {
        if (redirects === maxRedirects) {
          throw new MediaflowError(
            "TOO_MANY_REDIRECTS",
            "The source redirected too many times and could not be loaded.",
            { status: 502 }
          );
        }
        const location = response.headers.get("location")!;
        currentUrl = new URL(location, parsed).toString();
        continue;
      }

      return response;
    } catch (error) {
      if (error instanceof MediaflowError) throw error;
      if (error instanceof Error && error.name === "AbortError") {
        throw new MediaflowError(
          "TIMEOUT",
          "The request timed out while waiting for the source platform.",
          { status: 504, retryable: true }
        );
      }
      throw new MediaflowError(
        "NETWORK_ERROR",
        "Unable to connect to the source platform right now.",
        { status: 502, retryable: true }
      );
    } finally {
      clearTimeout(timer);
    }
  }

  throw new MediaflowError(
    "TOO_MANY_REDIRECTS",
    "The source redirected too many times and could not be loaded.",
    { status: 502 }
  );
}
