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
2. The child sees an original, grade-level Hindi passage and reads it aloud.
3. The backend transcribes the audio with Whisper (locally), aligns it word by word with the passage, and computes correct words per minute (CWPM), accuracy, tricky words and long pauses.
4. The app shows the result and **speaks** warm feedback to the parent.
5. Progress is tracked over time; "इस हफ़्ते कैसा रहा?" reads out a weekly summary.

## Screenshots

| Home | Reading | Result | Progress |
| --- | --- | --- | --- |
| _screenshot coming soon_ | _screenshot coming soon_ | _screenshot coming soon_ | _screenshot coming soon_ |

<!-- Add images to docs/screenshots/ and replace the placeholders above. -->

## Architecture

```
            Android phone (Chrome)                          Your machine / server
 ┌──────────────────────────────────────────┐     ┌──────────────────────────────────────────┐
 │  React PWA (Vite, TypeScript, Tailwind)  │     │  FastAPI  (backend/app)                  │
 │                                          │     │                                          │
 │  MediaRecorder ── webm/opus ─────────────┼────▶│  POST /api/assess                        │
 │                                          │     │    ffmpeg → 16 kHz mono WAV              │
 │  speechSynthesis (hi-IN) ◀── feedback ───┼─────│    faster-whisper (local, open-source)   │
 │                                          │     │    scoring.py  (deterministic alignment) │
 │  Fallback when backend is unreachable:   │     │    audio file deleted immediately        │
 │   Web Speech API (hi-IN)                 │     │    feedback: templates ─┐                │
 │   + scoring.ts (same algorithm)          │     │                         ▼ (optional)     │
 │  IndexedDB (Dexie) for offline history   │     │            Ollama qwen2.5:3b (local LLM) │
 └──────────────────────────────────────────┘     │  SQLite via SQLModel (text + scores only)│
          nginx serves the SPA and proxies /api ─▶└──────────────────────────────────────────┘
```

Shared contracts live in [`contracts/`](contracts/): the API ([`api.md`](contracts/api.md)), the scoring algorithm ([`scoring-spec.md`](contracts/scoring-spec.md)) with fixtures that both the Python and TypeScript implementations must pass, and the design tokens.

## Quick start

### Option A — Docker (zero configuration)

```bash
docker compose up --build
# open http://localhost:8080
```

The first start downloads the Whisper `small` model (~500 MB) into the `whisper-models` volume; `/api/health` reports `"whisper": "loading"` until it is ready. No `.env` file is needed.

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

# Frontend → http://localhost:5173   (in a second terminal; /api is proxied to :8000)
cd frontend
npm install
npm run dev
```

Optional LLM: install [Ollama](https://ollama.com) and run `ollama pull qwen2.5:3b`. The backend detects it at `http://localhost:11434`.

## Demo mode

Open **`http://localhost:5173/?demo=1`** (or `:8080/?demo=1` with Docker). Demo mode uses bundled sample data — no backend, no microphone — so judges can click through the whole flow on any device. The landing page for judges and NGOs is at **`/about`**.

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

Browsers only allow the microphone in a secure context (HTTPS or `localhost`). To test on a real Android phone, tunnel the Docker stack:

```bash
cloudflared tunnel --url http://localhost:8080
# open the printed https://….trycloudflare.com URL on the phone
```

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
cd backend && .venv/bin/pytest          # backend unit + API tests
cd frontend && npm run lint && npm test # oxlint + Vitest
cd frontend && npm run build            # type-check + production build
```

CI runs all of this on every push and pull request (`.github/workflows/ci.yml`).

## Known limitations

- Children's speech and background noise reduce ASR accuracy; results are a guide for parents, not a formal assessment.
- Whisper is trained to produce fluent text and may "correct" a child's misreading into the right word, which over-counts correct words. A verbatim Hindi ASR model would fix this.
- On CPU, transcription takes a few seconds per reading.
- The Web Speech fallback needs an internet connection on Chrome for Android.
- Benchmarks quoted above are national context, not validated outcomes of Padho Bolo.

## Roadmap

- Verbatim (non-normalising) Hindi ASR fine-tuned on children's speech
- More Indian languages
- NGO dashboard on PostgreSQL with consent-based sync
- On-device Whisper via WebGPU
- Full offline mode

## License

[MIT](LICENSE) © 2026 Padho Bolo contributors
