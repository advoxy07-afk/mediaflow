# MEDIAFLOW

> **Everything you want to save. One beautiful place.**

MEDIAFLOW is an ad-free, privacy-conscious universal media utility built with Next.js App Router, React, TypeScript, Tailwind CSS, Framer Motion, Lucide icons, Zod, and a modular backend service layer powered by FFmpeg and ffprobe.

---

## What Works Out of the Box

- **YouTube inspection (`youtube.service.ts`)** — Retrieves verified public metadata via YouTube's official oEmbed endpoint (and optionally **YouTube Data API v3** when `YOUTUBE_API_KEY` is configured), probes real CDN thumbnail resolutions (`maxresdefault`, `sddefault`, `hqdefault`, `mqdefault`), parses exact pixel dimensions and byte sizes, and exports verified JPG thumbnails, FFmpeg-converted PNG/WebP artwork, and structured JSON metadata.
- **Instagram classification & optional Meta oEmbed (`instagram.service.ts`)** — Validates and normalizes public Reel, post, story, highlight, and profile links without collecting passwords or session cookies. Uses Meta's official `instagram_oembed` API when `META_OEMBED_TOKEN` is configured; otherwise transparently discloses platform restrictions and links to Meta's official data export.
- **Real Media Utilities (`/utilities`)** — Powered by real server-side **FFmpeg / ffprobe**:
  - **Thumbnail Viewer**: Inspect and save every verified YouTube thumbnail size.
  - **Audio Converter**: Extract or convert audio from user-owned files to MP3, M4A (AAC), WAV, OGG, or FLAC (128–320 kbps).
  - **Image Converter**: Convert JPG, PNG, WebP, or GIF images with optional max-width scaling.
  - **File Inspector**: Read genuine container, MIME type, resolution, duration, codec, sample rate, and FPS metadata.
- **Local Download History (`/history`)** — Stored exclusively in browser `localStorage` with search, platform filters, item removal, and clear-all controls.
- **Live Capabilities & Honest Limits (`/platforms`)** — Queries `GET /api/media/capabilities` directly from the running backend.
- **Legal & Info Pages** — `/about`, `/privacy`, `/terms`, `/contact`.
- **Dark Titanium & Light Themes** — Persistent theme toggle with zero-FOUC initialization, reduced-motion support, keyboard navigation, and mobile bottom navigation.

---

## Security Controls

- Strict URL validation, scheme allowlisting (`http`/`https`), embedded-credential blocking, and non-standard port blocking.
- SSRF prevention with private/loopback/link-local/metadata IP blocking (`src/lib/security.ts`) and DNS resolution checks before outbound fetches.
- Manual redirect validation (max 3 redirects) and request timeouts.
- Allowlisted thumbnail proxy (`/api/media/thumbnail`) with magic-byte MIME verification.
- Safe filename sanitization against path traversal.
- Per-IP in-memory rate limiting.
- Isolated temporary storage with automatic TTL cleanup and immediate deletion after utility conversions.
- Argument-array `execFile` invocations only (zero shell interpolation).
- Strict HTTP security headers (`CSP`, `HSTS`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`).
- Never bypasses DRM, login walls, private accounts, or session-gated media.

---

## Local Development

### Prerequisites

- Node.js 20+ (tested on Node 22)
- `ffmpeg` and `ffprobe` installed on `PATH` (required for `/utilities` conversions and PNG/WebP thumbnail conversion)

### Setup

```bash
cd mediaflow
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000`.

### Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js dev server |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run lint` | Run ESLint |
| `npm test` | Run unit, security, and live integration tests |
| `npm run build` | Build production bundle |
| `npm start` | Run production server |

---

## Environment Variables

See `.env.example` for full documentation:

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `YOUTUBE_API_KEY` | empty | Optional YouTube Data API v3 key for duration, publish date, and description |
| `META_OEMBED_TOKEN` | empty | Optional Meta App Access Token for official Instagram oEmbed metadata |
| `MEDIAFLOW_ENABLE_YTDLP` | `false` | Optional opt-in stream adapter for user-owned/authorized media (requires `yt-dlp` binary) |
| `MEDIAFLOW_RATE_LIMIT_MAX` | `30` | Max requests per client IP per window |
| `MEDIAFLOW_RATE_LIMIT_WINDOW_MS` | `60000` | Rate limit window in ms |
| `MEDIAFLOW_MAX_UPLOAD_MB` | `50` | Max upload size for `/api/media/utility` |
| `MEDIAFLOW_MAX_DOWNLOAD_MB` | `250` | Max temporary export size |
| `MEDIAFLOW_REQUEST_TIMEOUT_MS` | `15000` | Outbound HTTP request timeout |
| `MEDIAFLOW_TEMP_TTL_MS` | `900000` | Temp file retention TTL (15 min) |
| `NEXT_PUBLIC_GITHUB_URL` | empty | Optional public repository link shown in header |

---

## API Endpoints

- `GET /api/health` — Service uptime, FFmpeg/yt-dlp status, and temp cleanup count.
- `GET /api/media/capabilities` — Live platform adapter status and disclosed limits.
- `POST /api/media/inspect` — Zod-validated URL inspection returning real metadata & available exports.
- `POST /api/media/process` — Creates and executes an export job (thumbnail JPG/PNG/WebP, metadata JSON, or opt-in authorized stream).
- `GET /api/media/status?jobId=...` — Polls status for asynchronous jobs.
- `GET /api/media/file/[jobId]` — Downloads a prepared temporary export with `Content-Disposition: attachment` and `nosniff`.
- `GET /api/media/thumbnail?url=...` — SSRF-guarded, allowlisted thumbnail image proxy.
- `POST /api/media/utility` — `multipart/form-data` endpoint for `inspect`, `convert-image`, and `convert-audio` using FFmpeg/ffprobe.

---

## Deployment

Because `/utilities` and export jobs rely on `ffmpeg`, `ffprobe`, and ephemeral disk storage, deploy the full Next.js server to a Node.js host or container platform that supports persistent binaries and `/tmp` storage (for example, Docker on Cloud Run, Fly.io, Railway, or a Linux VPS).

For serverless hosts like Vercel, the UI, URL validation, oEmbed metadata lookup, and direct CDN thumbnail exports run cleanly, while FFmpeg-based conversions should be backed by a dedicated Node.js container service.

---

## Troubleshooting

- **Audio/Image converter returns `CONVERTER_UNAVAILABLE`**: Verify `ffmpeg -version` and `ffprobe -version` succeed in the server environment.
- **Instagram returns `META_TOKEN_NOT_CONFIGURED`**: Expected when `META_OEMBED_TOKEN` is unset. Configure an approved Meta App Access Token server-side, or use Meta's official "Download Your Information" export.
- **Temporary download returns `FILE_EXPIRED`**: Export files expire after `MEDIAFLOW_TEMP_TTL_MS` (default 15 minutes). Re-run the export from the downloader card.

---

## License & Disclaimer

MEDIAFLOW is independent and not affiliated with YouTube, Google, Instagram, or Meta. Only download or process media you own or have explicit permission to save.
