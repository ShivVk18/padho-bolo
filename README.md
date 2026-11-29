# पढ़ो बोलो · Padho Bolo

**A voice-first Hindi reading coach that talks to parents who can't read.**

A child reads a short Hindi story aloud; Padho Bolo listens with an open-source speech model running on your own machine, checks every word with deterministic code, and *speaks* the result to the parent in simple Hindi.

> "आज रिया ने 42 शब्द प्रति मिनट सही पढ़े। कल से 5 ज़्यादा। 'बाज़ार' और 'खिड़की' में दिक्कत हुई। कल इन्हें फिर पढ़ेंगे।"

MIT licensed · no API keys · no paid services · `docker compose up` and go.

---

## The problem

Oral Reading Fluency (ORF) — how many words a child reads correctly per minute — is one of the clearest signals of foundational literacy. In India it is still mostly measured by teachers with a stopwatch and paper.

For context (public benchmarks, not claims about this product):

- **NIPUN Bharat** targets: Class 2 → 45–60 words per minute; Class 3 → at least 60 words per minute, read with meaning.
- The **Foundational Learning Study 2022** benchmark for Hindi places the average band at roughly 35–54 correct words per minute.

Strong AI reading tools already exist — for example Wadhwani AI's *Vaachan Samiksha* and Google's *Read Along* — but they serve schools, states and children. Nobody serves the **parent at home**, and many parents cannot read the screen themselves.

## The user

A low-literacy mother in India with an Android phone (Chrome). Her child is in Class 1–3 at a government school. She wants to help but can't tell whether her child read correctly. So every instruction and every result is **spoken in simple Hindi**, with big icons and colour — text is never the only signal.

## The one core flow

1. The parent taps one big button. The app says: *"आज की कहानी तैयार है। बच्चे को फ़ोन दीजिए और बटन दबाइए।"*
2. The child sees an original Hindi passage at their class **and level** and reads it aloud. While they read, words light up **live** (the app follows along over a WebSocket).
3. When they stop, the backend transcribes the whole reading with the main Whisper model, aligns it word by word with the passage, and computes correct words per minute (CWPM), accuracy, tricky words and long pauses — with deterministic code.
4. The app shows the result and **speaks** warm feedback to the parent. Three strong readings in a row → a level-up celebration.
5. Tricky words go to **अभ्यास** (practice): the child hears a word, says it, gets a tick. Three correct in a row = mastered.
6. **प्रगति** (the dashboard) shows a reading-health ring, speed vs. the class goal, accuracy, error mix, a 5-week calendar and next steps — and speaks the summary.

## Screenshots

| Home | Reading (live) | Result | Dashboard |
| --- | --- | --- | --- |
| _screenshot coming soon_ | _screenshot coming soon_ | _screenshot coming soon_ | _screenshot coming soon_ |

<!-- Add images to docs/screenshots/ and replace the placeholders above. -->

## Architecture

Two layers of speech recognition run on your own machine. The **live layer** only drives the highlighting;
the **final layer** produces the score. An LLM never touches a number.

```
            Android phone (Chrome PWA)                               Your machine / server (FastAPI)
 ┌───────────────────────────────────────────┐        ┌────────────────────────────────────────────────────┐
 │ Read screen                               │        │ WS /api/ws/read            (app/routes/ws.py)      │
 │  AudioWorklet → PCM16 16 kHz, 250 ms ─────┼─ wss ─▶│  audio kept in MEMORY only (never written to disk) │
 │                                           │        │                                                    │
 │  live highlighting ◀── partial ───────────┼────────│  LIVE LAYER  every 1.5 s, last 6 s of audio        │
 │   (correct / wrong / pending + cursor)    │        │   Hindi: LIVE_WHISPER_MODEL_HI (small, shared)     │
 │                                           │        │   English: LIVE_WHISPER_MODEL (base) · beam 1      │
 │                                           │        │   → incremental alignment → partial                │
 │                                           │        │   highlighting only — NEVER the score              │
 │  "रुकें" / 4 s silence / 90 s ───stop─────┼───────▶│                                                    │
 │                                           │        │  FINAL LAYER  whole buffer                         │
 │  result ◀──────────── final ──────────────┼────────│   WHISPER_MODEL (small, beam 5) → scoring.py       │
 │                                           │        │   → attempt_service.finalize_attempt               │
 │ Fallbacks:                                │        │      (save, level up/down, feedback templates /    │
 │  1. WS fails → same PCM as WAV → POST     │───────▶│       optional local Ollama, validated)            │
 │     /api/assess (same client_attempt_id)  │        │                                                    │
 │  2. server down → Web Speech (hi-IN) +    │        │  POST /api/attempts/import (offline sync,          │
 │     scoring.ts, IndexedDB, synced later ──┼───────▶│   server re-scores deterministically, idempotent)  │
 │  3. ?demo=1 → bundled data, no network    │        │                                                    │
 │                                           │        │  practice · levels · dashboard · overview          │
 │ TanStack Query cache, speechSynthesis TTS │◀───────│  SQLite / PostgreSQL via SQLModel (text + scores)  │
 └───────────────────────────────────────────┘        └────────────────────────────────────────────────────┘
       nginx serves the SPA and proxies /api (HTTP) and /api/ws/ (WebSocket upgrade)
```

Shared contracts live in [`contracts/`](contracts/): the API ([`api.md`](contracts/api.md)), the WebSocket protocol
([`ws-protocol.md`](contracts/ws-protocol.md)), the route map ([`routes.md`](contracts/routes.md)), TypeScript types
([`types.ts`](contracts/types.ts)), the scoring algorithm ([`scoring-spec.md`](contracts/scoring-spec.md)) with fixtures that
both the Python and TypeScript implementations must pass, and the design tokens.

### Accounts, accuracy and in-browser AI (v4)

- **Parent accounts.** `/register` → consent → add a child → onboarding (microphone check + tour) → home.
  Passwords are scrypt-hashed, only token hashes are stored, and every child, reading and dashboard belongs to one
  parent. The first parent to register on an existing database receives the children created before accounts.
  `AUTH_REQUIRED=false` turns accounts off (kiosk / tests). With no server, the app still works on one device
  without an account.
- **Accuracy.** Speech recognisers confuse some Hindi sounds and spellings even for a perfect reader (घर→गर,
  पेड़→पेर, हैं→है, अच्छी→अची…). The scorer now matches sound-alike words (scoring-spec §1b). On clean Hindi speech,
  correct words for a perfect reading: Whisper `small` 63% → **84%**, `large-v3-turbo` **91%**
  (about 2× slower on CPU: `WHISPER_MODEL=large-v3-turbo` if your server is fast enough).
- **Open AI models in the browser** (Settings → "ब्राउज़र में चलने वाला AI", opt-in, cached after the first download):
  Whisper small (~250 MB) gives instant on-device live highlighting and private offline checking (instead of
  Chrome's Web Speech, which sends audio to Google); Gemma 3 1B (~1 GB) writes new stories with the child's practice
  words, which the server validates before anyone reads them. The final score always comes from the server's Whisper
  pass and the deterministic scorer.

### Route map

**The landing page lives at `/`; the app starts at `/start`.**

| path | screen |
| --- | --- |
| `/` | landing page (own marketing layout — no app sidebar, top bar or bottom nav). Old demo links `/?demo=1` go to `/home?demo=1` |
| `/start` | smart entry into the app: no consent → `/welcome`; no child → `/setup`; else `/home` (all "Try the demo" buttons) |
| `/welcome` | first-run consent (spoken) |
| `/setup` · `/children` | add a child (name, class, avatar, reading language) · switch / add / remove children |
| `/home` | big "आज की कहानी पढ़ें" button, level path, today's suggestion |
| `/read/:passageId` | reading with live highlighting (back is guarded while recording: "पढ़ना रोकें?") |
| `/checking/:sessionId` | processing (always entered with `replace`) |
| `/result/:attemptId` | result — refresh-safe (`123`, `local-7` offline, `demo-1`); level-up celebration once per attempt |
| `/practice` | practise tricky words, one card at a time |
| `/dashboard` · `/dashboard/all` | selected child's dashboard · all-children overview (tutors / volunteers) |
| `/settings` | reading + app language, speech rate, server status, delete all data (spoken double confirm) |
| `/about` | redirects to `/` (old links keep working) · `*` → friendly 404 with a big "घर जाएँ" |

Layout is responsive (one component tree): phones (< 768px) get the top bar + bottom tabs घर · अभ्यास · प्रगति · सेटिंग;
tablets (768–1023px) an 80px icon rail; desktops (≥ 1024px) a 264px sidebar + 72px top bar (breadcrumb, child switcher,
connection pill, "पेज सुनें", हिं/EN, keyboard help: `R` replays the page, `?` lists shortcuts), content capped at 1200px.
Reading is "focus mode" (the sidebar collapses to the rail). The back button never leaves the app; the sidebar's
"About Padho Bolo" (and Settings on phones) opens the landing page.

## Dashboard and the reading-health score

`GET /api/children/{id}/dashboard` returns everything the parent dashboard draws (KPIs, a 30-day CWPM trend with the
class goal band, accuracy, last-7-day error mix, a 35-day activity calendar, tricky words with mastery, recent attempts
and two spoken next steps). `GET /api/dashboard/overview` lists every child with level, last CWPM, trend and health.
Both live in [`backend/app/dashboard.py`](backend/app/dashboard.py) and are fully deterministic.

**Reading health (0–100):**

```
score = 40 × min(1, latest CWPM ÷ class goal (low end))     speed, capped at the goal
      + 25 × accuracy over the last 7 days                  (0..1)
      + 20 × trend                                          1 improving · 0.5 steady / not enough data · 0 declining
      + 15 × (days read in the last 7 ÷ 7)                  consistency
```

*Trend* compares the average CWPM of the last 7 days with the 7 days before (a change of ≥ 2 CWPM counts).
If nothing was read in the last 7 days, the latest attempt's accuracy is used for the accuracy term.
**≥ 70 → strong** (green ring, happy owl) · **40–69 → growing** (amber) · **< 40 → "थोड़ी और मदद चाहिए"** (pink,
never "fail"). A child with no readings yet gets a friendly "पहली कहानी पढ़ें" instead of a score.

Class goals (CWPM, Hindi NIPUN-aligned): Class 1 25–45 · Class 2 45–60 · Class 3 60–75. English: 20–40 · 30–60 · 40–80.

## Quick start

### Option A — Docker (zero configuration)

```bash
docker compose up --build
# open http://localhost:8080
```

On the first start a one-shot `models-init` service downloads the Whisper models — `small` for the final score and
Hindi live highlighting (~500 MB, one shared instance) and `base` for English live highlighting (~150 MB) — into the
`whisper-models` volume, then the backend starts.
Later starts reuse the cache. No `.env` file is needed. While a model is still loading, `/api/health` reports
`"whisper": "loading"` and the app falls back to the browser recogniser instead of making anyone wait.

Optional local LLM for more natural feedback wording:

```bash
docker compose --profile llm up --build   # also starts Ollama and pulls qwen2.5:3b
```

Without the `llm` profile the backend automatically uses Hindi templates.

### Option B — Manual (no Docker)

Requirements: Python 3.11, Node 22+, ffmpeg.

```bash
# Backend  → http://localhost:8000
cd backend
python3.11 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
.venv/bin/uvicorn app.main:app --reload

# Frontend → http://localhost:5173   (in a second terminal; /api and the /api/ws/ WebSocket are proxied to :8000)
cd frontend
npm install
npm run dev
```

Optional LLM: install [Ollama](https://ollama.com) and run `ollama pull qwen2.5:3b`. The backend detects it at `http://localhost:11434`.

## Demo mode

Open **`http://localhost:5173/?demo=1`** (or `:8080/?demo=1` with Docker). Demo mode uses bundled sample data — no backend, no microphone — so judges can click through the whole flow on any device. The landing page for judges and NGOs is at **`/`**; its "Try the demo" button enters the app at `/start`.

## Configuration

Every variable is optional and has a safe default.

| Variable | Default | Purpose |
| --- | --- | --- |
| `WHISPER_MODEL` | `small` | faster-whisper model size/name, Hugging Face repo id, or a local CTranslate2 directory. Use `small` or larger: in our tests `tiny`/`base` wrote Hindi in Urdu script or translated it to English |
| `WHISPER_DEVICE` | `cpu` | `cpu` or `cuda` |
| `WHISPER_COMPUTE` | `int8` | CTranslate2 compute type (`int8`, `int8_float16`, `float16`, …) |
| `OLLAMA_URL` | `http://localhost:11434` (`http://ollama:11434` in Docker) | Optional local LLM endpoint |
| `OLLAMA_MODEL` | `qwen2.5:3b` | Ollama model used for feedback wording and new stories |
| `LLM_TIMEOUT_SEC` | `8` | After this, fall back to templates |
| `DATABASE_URL` | `sqlite:///./data/padho.db` (`sqlite:////data/padho.db` in Docker) | Any SQLAlchemy URL — PostgreSQL works without code changes |
| `CORS_ORIGINS` | `*` | Comma-separated allowed origins |
| `MAX_AUDIO_SEC` | `90` | Longest accepted recording |
| `LIVE_WHISPER_MODEL` | `base` | Fast model for **English** live highlighting only (never scores) |
| `LIVE_WHISPER_MODEL_HI` | `small` | Live model for **Hindi** (`base` writes Hindi speech in Latin/Urdu script). When it equals `WHISPER_MODEL` the main model instance is reused — no extra RAM |
| `LIVE_ENABLED` | `true` | `false` → no live model; reading still works, the final result is unchanged |
| `LIVE_INTERVAL_SEC` / `LIVE_WINDOW_SEC` | `1.5` / `6` | How often the live layer runs and how much recent audio it looks at |
| `MAX_LIVE_SESSIONS` | `3` | Concurrent live readings; more get a kind "BUSY" message |
| `SILENCE_STOP_SEC` | `4` | Auto-stop after this much silence once the child has started |
| `ASR_MOCK` | `0` | **CI / E2E only.** `1` loads no model and returns scripted transcripts (see below) |

Frontend build-time variables: `VITE_API_URL` (absolute API base including `/api`, e.g. `https://you-padho-bolo.hf.space/api`; default same-origin `/api`) and `VITE_BASE` (sub-path for GitHub Pages).

### Using an IndicWhisper Hindi model

Whisper `small` is multilingual. For better Hindi accuracy, use a Hindi-tuned checkpoint such as AI4Bharat's **IndicWhisper (Vistaar)** and convert it to CTranslate2 once:

```bash
pip install ctranslate2 transformers torch
ct2-transformers-converter --model <hf-id-or-path> \
  --output_dir models/indicwhisper-hi \
  --copy_files tokenizer.json preprocessor_config.json \
  --quantization int8

# manual run
WHISPER_MODEL=./models/indicwhisper-hi .venv/bin/uvicorn app.main:app
```

With Docker, copy the converted folder into the `whisper-models` volume (or bind-mount it) and set `WHISPER_MODEL=/models/indicwhisper-hi`.

## Deployment

**Backend → Hugging Face Spaces (Docker).** Create a Docker Space and push the contents of `backend/` (its `Dockerfile` works as-is). Spaces route traffic to port **7860**, so set the Space variable `PORT=7860` (the image's `CMD` reads `$PORT`) or add `app_port: 8000` to the Space's README front-matter. CPU Spaces work; the first request after a cold start waits for Whisper to load.

**Frontend → Vercel.** Import the repo, set *Root Directory* to `frontend`, and set `VITE_API_URL=https://<your-space>.hf.space/api`. Add a rewrite of all paths to `/index.html` for SPA routing. Set `CORS_ORIGINS` on the backend to your Vercel URL.

**Frontend → GitHub Pages.** `.github/workflows/pages.yml` builds with `VITE_BASE=/<repo>/` and copies `index.html` → `404.html`. Set the repository variable `VITE_API_URL` to use a hosted backend; otherwise the site runs in browser / demo mode.

### Testing on a phone (HTTPS)

Browsers only allow the microphone in a secure context (HTTPS or `localhost`), and an HTTPS page can only open a
**`wss://`** WebSocket. A plain `http://192.168.x.x` LAN address therefore gets no mic and no live highlighting.
Tunnel the Docker stack instead:

```bash
docker compose up --build
cloudflared tunnel --url http://localhost:8080
# open the printed https://….trycloudflare.com URL on the phone
```

The app builds the WebSocket URL from the page (`https:` → `wss://<same host>/api/ws/read`), nginx upgrades it, and
cloudflared forwards WebSockets out of the box. For the Vite dev server use `cloudflared tunnel --url http://localhost:5173`
(the dev proxy has `ws: true`).

## Real-time notes

- **Models:** the final score always uses `WHISPER_MODEL` (`small`, beam 5). For live highlighting, Hindi uses
  `LIVE_WHISPER_MODEL_HI` (`small`, reusing the main instance — `base` writes Hindi in Latin/Urdu script, so the
  highlighting could not move) and English uses `LIVE_WHISPER_MODEL` (`base`). The live layer only needs to know roughly
  where the child is; the final pass is what counts.
- **CPU latency (measured on an Apple-silicon Mac, int8):** a Hindi live tick (`small`, beam 1, 6 s window) takes about
  1.5 s; an English tick (`base`) about 0.4–0.5 s. The final pass (`small`, beam 5) took about 2.1 s for 17 s of audio.
  If a tick is still running when the next one is due, the next one is **skipped**, never queued — highlighting lags a
  little but work never piles up. Slower CPUs scale these numbers; measure on yours.
- **Privacy:** live audio stays in memory (a PCM buffer) and is cleared after the final pass, on cancel, on error and on
  disconnect. A disconnect before the result means nothing is saved.
- **Limits:** `MAX_LIVE_SESSIONS` (3) concurrent readings; a 30 s idle timeout; auto-stop after 4 s of silence or at 90 s.

## Images

Landing-page photos and the "उल्लू दीदी" mascot images in `frontend/public/images/` are **AI-generated and illustrative** (the site footer says so). They are web-optimised copies (~1.2 MB total) produced by `python3 scripts/prepare_images.py` from large source PNGs kept locally in `design/source-images/` (git-ignored). Every image has English + Hindi alt text. If a mascot image is missing, the app falls back to the original inline-SVG owl.

## Privacy

- Children's **audio is deleted immediately after transcription** — on success and on error. Only text and scores are stored.
- **No third-party APIs.** Speech recognition and the optional LLM run on your own machine or server.
- No accounts, no analytics, no data leaves the server you run.
- Deleting a child removes all of their attempts and word statistics.
- All reading passages are original; illustrations are original artwork, not photos of real children.

## Where we use AI — and where we don't

| Part | AI? | Details |
| --- | --- | --- |
| Speech-to-text | **Yes** | Whisper via faster-whisper, open-source, local |
| Scoring (CWPM, accuracy, errors, pauses, band) | **No** | Deterministic, tested code — the LLM never computes or changes a score |
| Feedback wording | Optional | Local LLM rephrases the facts warmly; output is validated and falls back to Hindi templates |
| New stories | Optional | LLM-generated passages are validated; seed passages are hand-written originals |
| Fallback recogniser | Browser | Web Speech API (hi-IN) when the backend is unreachable, scored by the same algorithm in TypeScript |

## How scoring works

Summary of [`contracts/scoring-spec.md`](contracts/scoring-spec.md):

1. Normalise Hindi words for comparison (NFC, nukta removed, chandrabindu → anusvara, ZWJ/ZWNJ removed).
2. Tokenise passage and transcript, then align them word by word (edit-distance alignment).
3. Mark each passage word **correct**, **wrong**, **skipped**, or **check** (near-miss or low-confidence word, flagged for another try rather than marked wrong).
4. `CWPM = correct words ÷ reading minutes` (minimum 3 s), plus accuracy, long pauses and up to five tricky words.
5. Band: red < 25, yellow 25–44, green ≥ 45 CWPM.

Python and TypeScript implementations are both tested against the same fixtures in [`contracts/scoring-fixtures.json`](contracts/scoring-fixtures.json).

## Testing

```bash
cd backend && .venv/bin/python -m pytest -q   # backend unit + API + WebSocket tests (Whisper / Ollama mocked)
cd frontend && npm run lint && npm test       # oxlint + Vitest
cd frontend && npm run build                  # type-check + production build
cd frontend && npm run e2e                    # Playwright, mobile 360×800 Chromium, real backend with ASR_MOCK=1
```

`npm run e2e` starts the backend itself (`ASR_MOCK=1 ASR_PRELOAD=false LLM_ENABLED=false`, a fresh SQLite file at
`/tmp/padho-a4.db`, port 8104) and Vite on 5104, with Chromium's fake microphone. It covers: first run → consent → setup →
home → live reading → result → back (button + browser) → dashboard → practice → settings; refresh on `/result/:id` and
`/dashboard`; server down (offline pill, cached child, bundled story); the 404 page; `?demo=1` with no backend; and the
level-up celebration. Set `E2E_PYTHON=python` if the backend deps are not in `backend/.venv`. If Chromium is missing:
`npx playwright install chromium`.

**ASR mock (`ASR_MOCK=1`).** No model is loaded and health is "ready" at once. The final pass returns every passage word,
0.4 s apart, with every 6th word (index % 6 == 4) replaced by a wrong word — so results are yellow/green with a few red
words. The live layer returns the first 2.5 words per second of audio. Practice is always correct. Never use it in
production: transcripts are scripted, not heard.

CI (`.github/workflows/ci.yml`) runs backend pytest, frontend lint + Vitest + build, and then the Playwright E2E job
with `ASR_MOCK=1`.

## Known limitations

- Children's speech and background noise reduce ASR accuracy; results are a guide for parents, not a formal assessment.
- Whisper is trained to produce fluent text and may "correct" a child's misreading into the right word, which over-counts correct words. A verbatim Hindi ASR model would fix this.
- On CPU, the final transcription takes a few seconds (longer on slow machines). Hindi live highlighting (`small`, ~1.5 s per tick) can lag a word or two behind on slower CPUs and may miss words the final pass gets right. The score is always from the final pass.
- If the WebSocket fails, the same recorded audio is uploaded to `POST /api/assess` (no live highlighting). When the server is busy (`MAX_LIVE_SESSIONS`) or Whisper is still loading, the app speaks the server's message instead.
- Mic and live highlighting need HTTPS / `wss://` on a phone (use a tunnel, see above).
- The dashboard needs the server; offline, the app keeps reading and practice working and shows a friendly note.
- The Web Speech fallback needs an internet connection on Chrome for Android and gives no word timings, so its CWPM is approximate until synced.
- The reading-health score is a simple, transparent heuristic for parents, not a validated assessment.
- Benchmarks quoted above are national context, not validated outcomes of Padho Bolo.

## Roadmap

- Verbatim (non-normalising) Hindi ASR fine-tuned on children's speech
- More Indian languages
- NGO dashboard on PostgreSQL with consent-based sync
- On-device Whisper via WebGPU
- Full offline mode

## License

[MIT](LICENSE) © 2026 Padho Bolo contributors
