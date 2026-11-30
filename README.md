# पढ़ो बोलो · Padho Bolo

**A voice-first Hindi reading coach for parents who can't read.**

A child reads a short Hindi story aloud. Padho Bolo follows along live, scores every word with deterministic code,
and *speaks* the result to the parent in simple Hindi. Speech recognition and the voice run on your own server with
open-source models, and parents can optionally download open models into their browser for instant highlighting and
new stories.

> "आज रिया ने 42 शब्द प्रति मिनट सही पढ़े। कल से 5 ज़्यादा। 'बाज़ार' और 'खिड़की' में दिक्कत हुई। कल इन्हें फिर पढ़ेंगे।"

MIT licensed · no API keys required · runs with `docker compose up`, or backend-free on Vercel

---

## Contents

1. [Why](#why)
2. [What a parent does](#what-a-parent-does)
3. [Features](#features)
4. [Quick start](#quick-start)
5. [Architecture](#architecture)
6. [Accuracy](#accuracy)
7. [Scoring, levels and the dashboard](#scoring-levels-and-the-dashboard)
8. [Accounts and privacy](#accounts-and-privacy)
9. [Where AI is used — and where it isn't](#where-ai-is-used--and-where-it-isnt)
10. [Configuration](#configuration)
11. [Testing](#testing)
12. [Deployment](#deployment)
13. [Known limitations](#known-limitations)
14. [Licences](#licences)

---

## Why

Oral reading fluency — how many words a child reads correctly per minute (CWPM) — is one of the clearest signals of
foundational literacy. In India it is still mostly measured by teachers with a stopwatch and paper.

For context (public benchmarks, not claims about this product): **NIPUN Bharat** targets Class 2 → 45–60 words per
minute and Class 3 → at least 60; the **Foundational Learning Study 2022** places the average Hindi band at roughly
35–54 CWPM.

Good AI reading tools exist for schools, states and children. Padho Bolo is built for the **parent at home** — often a
mother who cannot read the screen herself. Every instruction and every result is **spoken in simple Hindi**, with big
icons and colour, so text is never the only signal.

## What a parent does

1. **Opens the website** (`/`) and taps **"Try the demo"** → creates an account (phone number or email + password).
2. **Gives consent** and adds a child (name, class 1–3, avatar, reading language Hindi or English).
3. **Onboarding**: a microphone check ("बोलिए: नमस्ते"), an optional download of the in-browser AI models, and a
   short tour.
4. **Reads**: the child taps "शुरू करें", hears a spoken 3-2-1, then reads an original story at their class and level.
   Words light up **live** as they read.
5. **Hears the result**: the server checks the whole reading with Whisper, scores it, and the app speaks warm feedback.
   Three strong readings in a row → a level-up celebration.
6. **Practises** tricky words one at a time (listen → say → big green tick); three correct in a row = mastered.
7. **Follows progress** on the dashboard: reading-health ring, speed vs. the class goal, mistakes by kind, a reading
   calendar and two spoken next steps.

## Features

| | |
| --- | --- |
| **Live reading** | Word-by-word highlighting over a WebSocket while the child reads; on-device highlighting when the browser model is enabled |
| **Accurate final score** | The whole recording is transcribed by Whisper `small`; a deterministic scorer with sound-alike matching for Hindi ([Accuracy](#accuracy)) |
| **Spoken in Hindi** | Every screen speaks its message with a female Hindi voice (local Piper); replay with the speaker button or the `R` key |
| **Learning loop** | 45 original Hindi stories (3 per class × 5 levels) plus English stories; levels 1–5; practice words; never repeats the last 2 stories |
| **AI stories** | An open LLM in the browser (Gemma) writes new stories with the child's tricky words; the server validates them first |
| **Dashboard** | Reading-health score (0–100), speed bars with the class-goal band, month calendar, mistakes donut, recent readings, KPIs; an all-children overview for tutors |
| **Parent accounts** | Register / log in / log out; each parent sees only their own children |
| **Works without the server** | Offline, reading and practice keep working on the device and readings sync later; a build without a backend (Browser mode, e.g. on Vercel) scores in the browser and keeps everything on the device |
| **Web app layout** | Phone: top bar + bottom tabs · tablet: icon rail · desktop: floating sidebar, content capped at 1200 px; landing page at `/` |
| **Demo mode** | `/?demo=1` (redirects to `/home?demo=1`) — the whole flow with bundled data, no server, no microphone |

## Quick start

Four ways to run it:

| Mode | Command / where | Speech recognition and data |
| --- | --- | --- |
| **Full stack (Docker)** | `docker compose up --build` → http://localhost:3000 | Server Whisper + Piper voice + SQLite; the web app (Next.js) talks to the backend on :8000 |
| **Local development** | backend `uvicorn` on :8000 + `npm run dev` on :3000 | Same as above, with hot reload |
| **Browser mode** | Vercel (zero env vars) or any build without `NEXT_PUBLIC_API_URL` | No server: Web Speech API or in-browser Whisper, scores in the browser, data in IndexedDB |
| **Hugging Face Space** | One container on port 7860 ([Deployment](#deployment)) | Full stack in one container; Next.js proxies `/api` to FastAPI |

### Docker (recommended)

```bash
docker compose up --build
# open http://localhost:3000   (API: http://localhost:8000/api/health)
```

The `web` service is the Next.js standalone server (port `WEB_PORT`, default 3000). Its `NEXT_PUBLIC_API_URL` is baked
in at build time and defaults to `http://localhost:8000`, so the browser calls the backend directly (the backend's
`CORS_ORIGINS` defaults to `*`). After changing it, rebuild with `docker compose up --build`.

No `.env` file and no API keys are needed. On the first start a one-shot `models-init` service downloads the Whisper
models into the `whisper-models` volume (`small` ≈ 500 MB for scoring and Hindi live highlighting, `base` ≈ 150 MB for
English live highlighting); the Piper Hindi voice (≈ 60 MB) downloads on first use. Later starts reuse the cache.
While Whisper is still loading, `/api/health` reports `"whisper": "loading"` and the app reads with its fallback instead
of making anyone wait.

The landing page is at **`/`**; the app starts at **`/start`** (new visitor → register → consent → add a child →
onboarding → home).

Optional local LLM for warmer feedback wording (server side):

```bash
docker compose --profile llm up --build   # also starts Ollama and pulls qwen2.5:3b
```

Without it the backend uses Hindi/English templates — everything still works.

### Without Docker

Requirements: Python 3.11, Node 22+, ffmpeg.

```bash
# Backend → http://localhost:8000
cd backend
python3.11 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
.venv/bin/uvicorn app.main:app --reload

# Web app → http://localhost:3000   (second terminal)
cd frontend
npm install
NEXT_PUBLIC_API_URL=http://localhost:8000 npm run dev
```

`npm run dev` / `npm run build` use webpack on purpose (`next dev --webpack`): the Transformers.js worker and the Serwist
service worker need it. Put the variable in `frontend/.env.local` to avoid typing it. Alternatively
`NEXT_PUBLIC_API_URL=/` + `BACKEND_URL=http://localhost:8000` makes Next proxy `/api` (HTTP and the live WebSocket) to
the backend on the same origin. Without `NEXT_PUBLIC_API_URL` the app runs in **Browser mode** (no backend).

### Demo mode

Open `http://localhost:3000/?demo=1` (it redirects to `/home?demo=1`): bundled sample data, no backend, no microphone —
useful for showing the flow on any device. Image and model credits are at `/credits`.

### Testing on a phone

Browsers allow the microphone only on HTTPS (or `localhost`), and an HTTPS page can only open a `wss://` WebSocket.
The phone cannot reach `localhost:8000`, so build the web app for one origin (Next proxies `/api` to the backend
container) and tunnel port 3000:

```bash
NEXT_PUBLIC_API_URL=/ BACKEND_URL=http://backend:8000 docker compose up --build
cloudflared tunnel --url http://localhost:3000
# open the printed https://….trycloudflare.com URL on the phone
```

## Architecture

Speech recognition has two layers. The **live layer** only moves the highlighting; the **final layer** produces the
score. No language model ever computes or changes a number.

```
            Browser (Next.js web app / PWA)                            Server (FastAPI, your machine)
 ┌───────────────────────────────────────────────┐       ┌──────────────────────────────────────────────────────┐
 │ Read screen                                   │       │ WS /api/ws/read  (token in the start message)        │
 │  AudioWorklet → PCM16 16 kHz, 250 ms frames ──┼─ wss ▶│  audio kept in MEMORY only — never written to disk   │
 │                                               │       │                                                      │
 │  live highlighting ◀──────── partial ─────────┼───────│  LIVE LAYER  every 1.5 s, last 6 s                   │
 │   or, with the browser model enabled:         │       │   Hindi: Whisper small · English: Whisper base       │
 │   Whisper small in a Web Worker (WebGPU/WASM) │       │   highlighting only — never the score                │
 │   transcribes the last 8 s every 2 s          │       │                                                      │
 │                                               │       │  FINAL LAYER  whole recording                        │
 │  "रुकें" / 4 s silence / 90 s ──── stop ───────┼──────▶│   Whisper small (beam 5) → scoring.py                │
 │  result ◀──────────────── final ──────────────┼───────│   → save · level up/down · feedback (templates /     │
 │                                               │       │     optional Ollama, validated)                      │
 │ Fallbacks                                     │       │                                                      │
 │  1. WebSocket fails → same audio as WAV ──────┼──────▶│  POST /api/assess (idempotent client_attempt_id)     │
 │  2. server down → in-browser Whisper (or the  │       │                                                      │
 │     browser's speech API) + scoring.ts,       │       │  POST /api/attempts/import — offline sync,           │
 │     stored in IndexedDB, synced later ────────┼──────▶│   the server RE-SCORES deterministically             │
 │  3. ?demo=1 → bundled data, no network        │       │                                                      │
 │                                               │       │  GET /api/tts → Piper female Hindi voice (cached)    │
 │ Spoken messages ◀────── audio/wav ────────────┼───────│   (optional Sarvam Bulbul with SARVAM_API_KEY)       │
 │  (browser voice as fallback)                  │       │                                                      │
 │                                               │       │  accounts · practice · levels · dashboard · stories  │
 │ Gemma (browser LLM) → new story ──────────────┼──────▶│  POST /api/passages/generated (validated)            │
 │                                               │       │  SQLite / PostgreSQL via SQLModel (text + scores)    │
 └───────────────────────────────────────────────┘       └──────────────────────────────────────────────────────┘
   Next.js serves the web app; the browser calls FastAPI directly (NEXT_PUBLIC_API_URL=http://…:8000) or through
   Next's same-origin /api proxy (NEXT_PUBLIC_API_URL=/ + BACKEND_URL), which also forwards the /api/ws/ WebSocket
```

**Stack.** Web app: Next.js 16 (App Router, webpack build), React 19, TypeScript, Tailwind CSS v4, TanStack Query,
Zustand, Dexie (IndexedDB), Framer Motion, Recharts, Serwist (PWA service worker), Transformers.js; tests with Vitest,
Testing Library and Playwright; ESLint (`eslint-config-next`). Backend: FastAPI, SQLModel, faster-whisper, Piper.

### Project structure

```
backend/app/                FastAPI app: routes/, scoring.py, dashboard.py, tts.py, live ASR, accounts
contracts/                  shared API / WebSocket / route docs, types.ts, scoring spec + fixtures (imported by both sides)
frontend/
  next.config.ts            standalone output (NEXT_OUTPUT), /api rewrites (BACKEND_URL), Serwist, @contracts alias
  src/app/
    (marketing)/            landing page `/` and `/credits` (server components)
    (app)/                  the web app: start, register, login, welcome, setup, onboarding, home, read/[passageId],
                            checking, result/[attemptId], practice, dashboard, children, settings
    api/frontend-health/    liveness route for Docker / uptime checks (`/api/health` belongs to FastAPI)
    sw.ts, manifest.ts      PWA service worker source and web manifest
  src/components/app/shell/ app shell: top bar, side rail / sidebar, bottom tabs, guards, back-guard, shortcuts
  src/components/app/screens/  one component per app screen (Read, Result, Dashboard, Practice, Settings, …)
  src/components/marketing/    landing page sections
  src/lib/router.tsx        router seam: the react-router-style API the screens use, implemented on next/navigation
  src/lib/navGuard.ts       in-app history stack and the reading back-guard ("पढ़ना रोकें?")
  src/instrumentation-client.ts  installs the back-guard before Next.js's own popstate listener
  src/lib/                  api client, scoring.ts, live audio, browser AI, IndexedDB sync, TTS
  e2e/                      Playwright specs (projects `backend` and `browser`)
deploy/huggingface/         one-container Hugging Face Space (Dockerfile, start.sh, build-space.sh)
```

Shared contracts live in [`contracts/`](contracts/): the API ([`api.md`](contracts/api.md)), the WebSocket protocol
([`ws-protocol.md`](contracts/ws-protocol.md)), the route map ([`routes.md`](contracts/routes.md)), TypeScript types
([`types.ts`](contracts/types.ts)) and the scoring algorithm ([`scoring-spec.md`](contracts/scoring-spec.md)) with
fixtures that both the Python and TypeScript scorers must pass.

### In-browser AI (optional)

Offered during onboarding and in **Settings → ब्राउज़र में चलने वाला AI**. Open models run inside the parent's browser
with [transformers.js](https://huggingface.co/docs/transformers.js) (WebGPU when available, otherwise WASM), downloaded
once and cached by the browser:

| Model | Size | What it does |
| --- | --- | --- |
| Whisper small (`onnx-community/whisper-small`) | ~250 MB | Instant on-device live highlighting; private offline checking without the server |
| Gemma 3 1B instruct (`onnx-community/gemma-3-1b-it-ONNX`) | ~1 GB | Writes a new story with the child's practice words; the server checks script, length for the level, the practice words and a child-safe word list before saving it |

The final score still comes from the server's Whisper pass and the deterministic scorer.

## Accuracy

Speech recognisers write correctly read Hindi with predictable sound and spelling confusions — aspirated vs. plain
(घर → गर), the flap ड़ (पेड़ → पेर), long vs. short vowels (मीना → मिना), dropped nasals (हैं → है), श/ष/स,
doubled consonants (अच्छी → अची), ए/ई heard as य (गए → गय). The scorer compares a **sound-alike key**
([scoring-spec §1b](contracts/scoring-spec.md)) so these never count against the child, while a genuinely different
word (आम ↔ केला, घर ↔ घी) is still marked wrong.

Measured on 15 seed stories (654 words) read by a perfect reader (macOS Hindi text-to-speech), with the server's
settings:

| Whisper model | Exact matching | With sound-alike matching | Time to check a 1-minute reading (Apple-silicon CPU) |
| --- | --- | --- | --- |
| `small` (used) | 63 % | **84 %** | ~16 s |
| `large-v3-turbo` | — | 91 % | ~30 s |

Children's speech and noisy rooms lower these numbers; results are a guide for parents, not a formal assessment.

## Scoring, levels and the dashboard

**Scoring** ([`contracts/scoring-spec.md`](contracts/scoring-spec.md)):

1. Normalise words (NFC, nukta, chandrabindu → anusvara, joiners), plus the sound-alike key for Hindi.
2. Align passage and transcript word by word (edit-distance alignment).
3. Mark each passage word **correct**, **wrong**, **skipped** or **check** (near miss / low confidence).
4. `CWPM = correct words ÷ reading minutes` (minimum 3 s), plus accuracy, long pauses (> 3 s) and up to five tricky words.
5. Colour band per language and class (Hindi: red < 25, yellow 25–44, green ≥ 45 CWPM).

**Levels** (1–5 per class and reading language): three readings in a row at the current level, all green and ≥ 90 %
accurate → next level. Three red readings in a row → one level easier, announced gently ("आज आसान कहानी पढ़ेंगे").
The next story matches the level, prefers stories with practice words and never repeats the last two.

**Reading health (0–100)**, deterministic ([`backend/app/dashboard.py`](backend/app/dashboard.py)):

```
score = 40 × min(1, latest CWPM ÷ class goal (low end))
      + 25 × accuracy over the last 7 days
      + 20 × trend        (1 improving · 0.5 steady / not enough data · 0 declining; ≥ 2 CWPM change)
      + 15 × (days read in the last 7 ÷ 7)
```

≥ 70 strong · 40–69 growing · < 40 "थोड़ी और मदद चाहिए" (never "fail"). Class goals (CWPM): Hindi 25–45 · 45–60 · 60–75;
English 20–40 · 30–60 · 40–80.

## Accounts and privacy

- **Parent accounts.** Passwords are hashed with scrypt (Python standard library); only a SHA-256 of each session token
  is stored; sessions last 60 days; 10 failed logins in 10 minutes pause logins for that account. Every child, reading
  and dashboard belongs to one parent; another parent's data answers "not found". The first parent to register on an
  existing database receives the children created before accounts existed.
- **Children's audio is never stored.** Uploads are deleted right after transcription (also on errors); live audio stays
  in memory and is cleared after the result, on cancel and on disconnect. Only text and scores are saved.
- **No third-party services by default.** Speech recognition, scoring, the voice and the optional LLM run on your
  server; the optional browser models run on the parent's device.
- **Browser mode** (no backend, e.g. the Vercel build): profiles, readings and scores stay in the browser's IndexedDB
  on that device; nothing is sent to a Padho Bolo server. In-browser Whisper runs on the device. The fallback, the
  browser's own Web Speech API, may send audio to the browser vendor's speech service (Chrome does) — download the
  in-browser Whisper model to avoid that.
- Deleting a child removes all of their readings and statistics; Settings can delete everything.
- Stories are original; landing-page photos and the mascot images are AI-generated and illustrative.

## Where AI is used — and where it isn't

| Part | AI? | Details |
| --- | --- | --- |
| Speech-to-text (score) | Yes | Whisper `small` via faster-whisper, open source, on the server |
| Live highlighting | Yes | Whisper on the server, or Whisper in the browser if enabled |
| Scoring, levels, health score | **No** | Deterministic, tested code — no model ever computes or changes a number |
| Spoken messages | Yes | Piper (open-source Hindi voice) on the server; browser voice as fallback |
| Feedback wording | Optional | Gemini/Groq (with `LLM_API_KEY`) or local Ollama rephrases the facts; validated, falls back to templates |
| New stories | Optional | Gemma in the browser (or Ollama on the server); validated before anyone reads them |

## Configuration

Every setting has a working default; set environment variables only to change them.

| Variable | Default | Meaning |
| --- | --- | --- |
| `WHISPER_MODEL` | `small` | Model for the final score (also Hindi live highlighting) |
| `LIVE_WHISPER_MODEL_HI` / `LIVE_WHISPER_MODEL` | `small` / `base` | Live-highlighting model for Hindi / English |
| `WHISPER_DEVICE` / `WHISPER_COMPUTE` | `cpu` / `int8` | faster-whisper device and precision |
| `LIVE_ENABLED` | `true` | Server live highlighting on/off |
| `MAX_LIVE_SESSIONS` | `3` | Concurrent live readings; more answer "busy" |
| `MAX_AUDIO_SEC` | `90` | Longest reading |
| `TTS_PROVIDER` | `auto` | `auto` (Sarvam if a key is set, else Piper) · `piper` · `sarvam` · `none` (browser voice) |
| `TTS_VOICE_HI` / `TTS_VOICE_EN` | `hi_IN-priyamvada-medium` / `en_US-amy-medium` | Piper voices |
| `SARVAM_API_KEY` | — | Optional; only for Sarvam Bulbul voices |
| `AUTH_REQUIRED` | `true` | Parent accounts; `false` = open single-device kiosk |
| `SESSION_DAYS` | `60` | Login session length |
| `DATABASE_URL` | `sqlite:///./data/padho.db` | SQLite or PostgreSQL |
| `CORS_ORIGINS` | `*` | Comma-separated origins when the web app is hosted elsewhere |
| `LLM_PROVIDER` | `auto` | `auto` (hosted API if `LLM_API_KEY` is set, else Ollama) · `openai` · `ollama` |
| `LLM_API_KEY` | — | Optional key for any OpenAI-compatible API (free tiers: Gemini, Groq, OpenRouter) |
| `LLM_BASE_URL` / `LLM_MODEL` | Gemini endpoint / `gemini-2.5-flash` | e.g. `https://api.groq.com/openai/v1` + `llama-3.3-70b-versatile` |
| `LLM_ENABLED` / `OLLAMA_URL` / `OLLAMA_MODEL` | `true` / `http://localhost:11434` / `qwen2.5:3b` | Optional server LLM (local) |
| `ASR_MOCK` | `0` | Scripted transcripts for CI only — never in production |

**Web app (Next.js).** `NEXT_PUBLIC_*` values are inlined into the JavaScript at **build time**; `BACKEND_URL` is also
read at build time (rewrites are baked into the build). Changing any of them means rebuilding.

| Variable | Default | Meaning |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | unset (Docker image: `http://localhost:8000`) | unset/empty → **Browser mode**, no backend · `/` → same-origin `/api` (use with `BACKEND_URL`) · `https://host` → the browser calls that backend directly (allow the web app's origin in the backend's `CORS_ORIGINS`) |
| `BACKEND_URL` | unset | When set, `next start` / `server.js` proxies `/api/*` (HTTP and the `/api/ws/read` WebSocket) to `${BACKEND_URL}/api/*` |
| `NEXT_OUTPUT` | unset | `standalone` → self-contained `server.js` build (used by the Docker images) |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` | Absolute site URL for metadata / social previews |
| `PORT` / `HOSTNAME` | `3000` / `0.0.0.0` | Where the standalone server listens (runtime) |
| `WEB_PORT` (compose) | `3000` | Host port of the `web` service |

## Testing

```bash
cd backend && .venv/bin/python -m pytest -q     # unit + API + WebSocket + accounts + TTS (Whisper/Ollama mocked)
cd frontend && npm run lint && npm run typecheck # ESLint (eslint-config-next) + tsc --noEmit
cd frontend && npm test                          # Vitest
cd frontend && npm run build                     # production build (next build --webpack)
cd frontend && npm run e2e                       # Playwright (Chromium, muted): projects `backend` and `browser`
```

The E2E suite makes two production builds itself (`.next-e2e` with `NEXT_PUBLIC_API_URL=/` + `BACKEND_URL`, served on
5104, and `.next-e2e-browser` without a backend, on 5105) and starts its own backend (port 8104, `ASR_MOCK=1`, fresh
SQLite; Python from `E2E_PYTHON`, default `backend/.venv/bin/python`). It covers: landing → register →
consent → setup → onboarding → live reading → result → back navigation → dashboard → practice → settings; refresh on
`/result/:id` and `/dashboard`; server down; 404; demo mode; level-up; the responsive sidebar / rail / bottom tabs; and
the landing page, plus Browser mode. CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs pytest, lint +
typecheck + Vitest + build, and the E2E job (both projects).

## Deployment

The backend needs **CPU and memory for Whisper** (plan for ≥ 2 vCPU and ≥ 4 GB RAM; more CPU = faster results),
**WebSockets**, a **persistent disk** (SQLite database + model cache) and **HTTPS** (browsers allow the microphone only
on HTTPS). The simplest production setup is one server running `docker compose up -d` behind an HTTPS reverse proxy.

| Option | Fits when | Notes |
| --- | --- | --- |
| **A small VPS** (e.g. Hetzner, DigitalOcean, AWS Lightsail, Oracle Cloud's Always Free Arm instances) | Recommended for a pilot | Install Docker, run `NEXT_PUBLIC_API_URL=/ BACKEND_URL=http://backend:8000 docker compose up -d --build` (one origin) and put Caddy with Let's Encrypt in front of port 3000. WebSockets, disk and models work exactly as on a laptop |
| **Hugging Face Spaces (Docker)** | Free public demo | One container: Next.js on 7860 + FastAPI on 127.0.0.1:8000, models baked in — see below |
| **Fly.io / Railway / Render** | Managed containers | Choose a plan with ≥ 4 GB RAM and a persistent volume; free tiers are usually too small for Whisper |
| **Vercel** | Web app only, free | Zero env vars → Browser mode; or point it at a hosted backend — see below |

GitHub Pages is no longer used: it serves static files only, and the Next.js app needs a server (route handlers,
rewrites, redirects). Vercel replaces the old Pages workflow.

### Vercel (web app)

1. Import the repository in Vercel and set **Root Directory** = `frontend`. Vercel detects Next.js; the build command
   is the `build` script (`next build --webpack`), so no `vercel.json` is needed.
2. Keep **"Include files outside the root directory in the Build Step"** enabled (it is on by default): the app imports
   `../contracts`.
3. With **no environment variables** the site runs in **Browser mode**: no backend, speech recognition through the
   browser (Web Speech API, or in-browser Whisper after the optional download), scoring in the browser, data in
   IndexedDB on the device.
4. Optional: set `NEXT_PUBLIC_API_URL` to a hosted backend (e.g. `https://<user>-padho-bolo.hf.space`) and redeploy
   (it is a build-time value). The backend must then allow the Vercel origin: `CORS_ORIGINS=https://<project>.vercel.app`
   (or keep the default `*`).

### Hugging Face Space (full stack, one container)

```bash
deploy/huggingface/build-space.sh            # assembles build/hf-space (frontend/, backend/, contracts/, Dockerfile, start.sh)
cd build/hf-space && git init && git remote add origin https://huggingface.co/spaces/<you>/padho-bolo
git add . && git commit -m "Padho Bolo demo" && git push -u origin main
```

The image builds the web app with `NEXT_OUTPUT=standalone`, `NEXT_PUBLIC_API_URL=/` and
`BACKEND_URL=http://127.0.0.1:8000`; [`start.sh`](deploy/huggingface/start.sh) runs `node server.js` on 7860 (the Space's
`app_port`) and uvicorn on 127.0.0.1:8000, and exits if either one dies so the Space restarts. Whisper `small` + `base`
and the Piper voices are baked in. Optional Space secret: `LLM_API_KEY`. The database lives in `/tmp` and is reset
when the Space restarts.

## Known limitations

- Children's speech and background noise reduce recognition accuracy; Whisper may "correct" a misread word into the
  right one, which over-counts correct words. A verbatim Hindi model trained on children's speech would help.
- On a CPU server the final check of a 1-minute reading takes ~15–20 s; server-side Hindi live highlighting can lag a
  word or two. With the browser model it runs on the device instead.
- The in-browser models are large downloads (~250 MB and ~1 GB) and are fastest with WebGPU (recent Chrome on a laptop).
- The dashboard needs the server; offline, reading and practice keep working and sync later.
- In Browser mode the final score is only as good as the browser's recogniser: it needs the in-browser Whisper download
  (~250 MB) for good Hindi results, otherwise it falls back to the Web Speech API (quality varies by browser; not
  available in every browser).
- `NEXT_PUBLIC_API_URL` (and `BACKEND_URL`) are build-time settings: changing the backend means rebuilding the web app.
- Navigation state that a screen hands to the next one (e.g. a fresh result) is kept in memory; a full page reload
  drops it (as with the earlier in-memory router), so the screen falls back to what it can load on its own.
- The reading-health score is a transparent heuristic for parents, not a validated assessment; the benchmarks quoted
  above are national context, not outcomes of Padho Bolo.

## Licences

- Code: [MIT](LICENSE) © 2026 Padho Bolo contributors.
- **Piper Hindi voice `hi_IN-priyamvada-medium`: the voice's training dataset is CC BY-NC-SA 4.0 — non-commercial use.**
  For a commercial product, use another voice or a licensed provider (e.g. `SARVAM_API_KEY`).
- Whisper (MIT), faster-whisper (MIT), transformers.js (Apache-2.0), Gemma (Gemma Terms of Use), Lucide icons (ISC).
