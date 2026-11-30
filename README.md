# पढ़ो बोलो · Padho Bolo

**A voice-first Hindi reading coach for parents who can't read.**

A child reads a short Hindi story aloud. Padho Bolo follows along, scores every word with deterministic code, and
*speaks* the result to the parent in simple Hindi. It is one Next.js app: the scoring, the speech recognition, the
levels and the dashboard all run in the browser, and each family's data stays on their own phone.

> "आज रिया ने 42 शब्द प्रति मिनट सही पढ़े। कल से 5 ज़्यादा। 'बाज़ार' और 'खिड़की' में दिक्कत हुई। कल इन्हें फिर पढ़ेंगे।"

MIT licensed · no accounts, no database server · deploys to Vercel for free · optional Gemini wording with one API key

Team **Panther** — Shivansh Saxena, Gargi Sharma, Neeraj Dhakhad

---

## Contents

1. [Why](#why)
2. [What a parent does](#what-a-parent-does)
3. [Features](#features)
4. [Quick start](#quick-start)
5. [How it works](#how-it-works)
6. [Accuracy](#accuracy)
7. [Scoring, levels and the dashboard](#scoring-levels-and-the-dashboard)
8. [Privacy](#privacy)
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

1. **Opens the website** (`/`) and taps **"Try the demo"**.
2. **Gives consent** and adds a child (name, class 1–3, avatar, reading language Hindi or English). No account needed.
3. **Onboarding**: a microphone check ("बोलिए: नमस्ते"), an optional download of the in-browser AI models, a short tour.
4. **Reads**: the child taps "शुरू करें", hears a spoken 3-2-1, then reads an original story at their class and level.
5. **Hears the result**: the app scores every word and speaks warm feedback (phrased by Gemini when a key is set,
   otherwise by built-in templates). Three strong readings in a row → a level-up celebration.
6. **Practises** tricky words one at a time (listen → say → big green tick); three correct in a row = mastered.
7. **Follows progress** on the dashboard: reading-health ring, speed vs. the class goal, mistakes by kind, a reading
   calendar and two spoken next steps.

## Features

| | |
| --- | --- |
| **Reading check in the browser** | Chrome's speech recognition by default; or the open Whisper model running inside the browser (private, one-time ~250 MB download) with live word highlighting |
| **Deterministic scoring** | Word-by-word alignment with sound-alike matching for Hindi ([Accuracy](#accuracy)); no model ever computes a number |
| **Spoken in Hindi** | Every screen speaks its message with the device's Hindi voice; replay with the speaker button or the `R` key |
| **Learning loop** | 45 original Hindi stories (3 per class × 5 levels) plus English stories; levels 1–5; practice words with mastery; never repeats the last 2 stories |
| **New stories with tricky words** | Gemini (server key) or Gemma (in the browser) writes a story with the child's practice words; every story is validated (script, length for the level, the practice words, a child-safe word list) before it is used |
| **Dashboard** | Reading-health score (0–100), speed bars with the class-goal band, month calendar, mistakes donut, recent readings, KPIs; an all-children overview for tutors |
| **Several children per phone** | Switch child from the top bar; each child has their own level, practice words and dashboard |
| **Web app layout** | Phone: top bar + bottom tabs · tablet: icon rail · desktop: floating sidebar; landing page at `/` (server-rendered) |
| **Installable (PWA)** | Add to home screen; the app shell, fonts and images are cached |
| **Demo mode** | `/?demo=1` — the whole flow with bundled sample data, no microphone |

## Quick start

Requirements: Node 22+ and Chrome (the speech recognition and the in-browser models need it).

```bash
cd frontend
npm install
npm run dev          # http://localhost:3000
```

Optional AI wording — create `frontend/.env` (git-ignored; see `.env.example`) with your Gemini key from
[Google AI Studio](https://aistudio.google.com/apikey):

```bash
GEMINI_API_KEY=your-key-here
```

### Docker

```bash
docker compose up --build        # http://localhost:3000
```

Compose reads the same `frontend/.env` (or a `.env` next to `docker-compose.yml`), so the Gemini key lives in
one place. It is passed to the container at run time — never baked into the image — so changing it only needs a restart.

### Demo mode

Open `/?demo=1` (or "Watch 2-min video" on the landing page): the whole flow with sample data for "रिया", no
microphone needed.

### Testing on a phone

Speech recognition and the microphone need HTTPS. Run the app and open a tunnel, e.g.
`npx cloudflared tunnel --url http://localhost:3000`, then open the printed `https://…trycloudflare.com` URL in Chrome
on the phone. Or deploy to Vercel (below) — that is already HTTPS.

## How it works

```
 Browser (Chrome on the parent's phone)                         Next.js server (Vercel / Docker)
 ┌──────────────────────────────────────────────────────┐       ┌──────────────────────────────┐
 │ Screens (React, client-rendered)                     │       │ "/"  landing  (static, RSC)  │
 │ Mic → Web Speech API  or  Whisper (transformers.js)  │       │ /credits      (static)       │
 │ Deterministic scorer · levels · practice · dashboard │──────▶│ /api/ai/feedback  ┐ optional │──▶ Gemini
 │ IndexedDB (children, readings, stories)              │ facts │ /api/ai/story     │ GEMINI_  │   (Google AI
 │ Speech synthesis (Hindi voice of the device)         │  only │ /api/ai/status    ┘ KEY      │    Studio key)
 └──────────────────────────────────────────────────────┘       └──────────────────────────────┘
```

- **Pages**: the landing page and `/credits` are server-rendered and statically generated. Every app screen is a
  client component loaded with `next/dynamic({ ssr: false })` — IndexedDB, the microphone, speech and Web Workers
  never run on the server.
- **The server only ever receives** the child's first name, the score and the tricky words (for Gemini to phrase a
  message or write a story) — never audio, and only when `GEMINI_API_KEY` is set.
- **Nothing is required on the server**: without a key the app uses its built-in Hindi templates and bundled stories.

### Project structure

```
frontend/
  contracts/            shared types, design tokens, scoring spec + fixtures
  src/app/
    (marketing)/        "/" landing page, /credits          (Server Components)
    (app)/              every app route as a client page    (start, welcome, setup, home, read/[id], …)
    api/ai/             feedback, story, status            (optional Gemini, server-only key)
    layout.tsx          fonts (next/font), metadata, manifest; sw.ts = Serwist service worker
  src/components/
    app/shell/          responsive shell: sidebar / icon rail / bottom nav, top bar, back guard
    app/screens/        the screens
    marketing/          landing page sections (+ small client islands)
    dashboard/ learn/ live/ decor/ …
  src/lib/
    scoring.ts          deterministic scorer (spec in contracts/scoring-spec.md)
    levels.ts           levels 1–5 · mastery.ts  practice mastery · localDashboard.ts  dashboard + overview
    localStory.ts       practice-word stories (Gemini or in-browser Gemma) · ai/  prompts, validators, LLM client
    webspeech.ts  live/  browserAI/  audio/   speech recognition, live reading, in-browser Whisper/Gemma
    db.ts               IndexedDB (Dexie) · router.tsx + navGuard.ts  router seam and the "पढ़ना रोकें?" guard
  e2e/                  Playwright (scripted voice + a fake Gemini server)
```

### In-browser AI (optional)

Offered during onboarding and in **Settings**. Open models run inside the parent's browser with
[transformers.js](https://huggingface.co/docs/transformers.js) (WebGPU when available, otherwise WASM), downloaded once
and cached by the browser:

| Model | Size | What it does |
| --- | --- | --- |
| Whisper small (`onnx-community/whisper-small`) | ~250 MB | Live highlighting and the whole reading check on the device; nothing leaves the phone |
| Gemma 3 1B instruct (`onnx-community/gemma-3-1b-it-ONNX`) | ~1 GB | Writes a new story with the child's practice words when no Gemini key is set |

## Accuracy

Speech recognisers write correctly read Hindi with predictable sound and spelling confusions — aspirated vs. plain
(घर → गर), the flap ड़ (पेड़ → पेर), long vs. short vowels (मीना → मिना), dropped nasals (हैं → है), श/ष/स,
doubled consonants (अच्छी → अची), ए/ई heard as य (गए → गय). The scorer compares a **sound-alike key**
([scoring-spec §1b](frontend/contracts/scoring-spec.md)) so these never count against the child, while a genuinely
different word (आम ↔ केला, घर ↔ घी) is still marked wrong.

Measured earlier on 15 seed stories (654 words) read by a perfect reader (macOS Hindi text-to-speech), transcribed by
Whisper `small` (the same model the browser downloads, there run as quantised ONNX):

| Whisper model | Exact matching | With sound-alike matching |
| --- | --- | --- |
| `small` | 63 % | **84 %** |
| `large-v3-turbo` | — | 91 % |

Chrome's own speech recognition has not been measured the same way. Children's speech and noisy rooms lower these
numbers; results are a guide for parents, not a formal assessment.

## Scoring, levels and the dashboard

**Scoring** ([`frontend/contracts/scoring-spec.md`](frontend/contracts/scoring-spec.md), [`scoring.ts`](frontend/src/lib/scoring.ts)):

1. Normalise words (NFC, nukta, chandrabindu → anusvara, joiners), plus the sound-alike key for Hindi.
2. Align passage and transcript word by word (edit-distance alignment).
3. Mark each passage word **correct**, **wrong**, **skipped** or **check** (near miss / low confidence).
4. `CWPM = correct words ÷ reading minutes` (minimum 3 s), plus accuracy, long pauses (> 3 s) and up to five tricky words.
5. Colour band per language and class (Hindi: red < 25, yellow 25–44, green ≥ 45 CWPM).

**Levels** ([`levels.ts`](frontend/src/lib/levels.ts), 1–5 per child and reading language): three readings in a row at
the current level, all green and ≥ 90 % accurate → next level. Three red readings in a row → one level easier,
announced gently ("आज आसान कहानी पढ़ेंगे"). The next story matches the level, prefers the practice words and never
repeats the last two.

**Practice** ([`mastery.ts`](frontend/src/lib/mastery.ts)): up to five words from the last 14 days' mistakes; three
correct tries in a row = mastered, and the word leaves the list.

**Reading health (0–100)**, deterministic ([`localDashboard.ts`](frontend/src/lib/localDashboard.ts)):

```
score = 40 × min(1, latest CWPM ÷ class goal (low end))
      + 25 × accuracy over the last 7 days
      + 20 × trend        (1 improving · 0.5 steady / not enough data · 0 declining; ≥ 2 CWPM change)
      + 15 × (days read in the last 7 ÷ 7)
```

≥ 70 strong · 40–69 growing · < 40 "थोड़ी और मदद चाहिए" (never "fail"). Class goals (CWPM): Hindi 25–45 · 45–60 · 60–75;
English 20–40 · 30–60 · 40–80.

## Privacy

- **Everything stays on the phone.** Children, readings, scores, levels and stories are stored in the browser's
  IndexedDB. There are no accounts and no database server. Settings → "delete everything" removes it all.
- **Children's audio is never stored or uploaded by Padho Bolo.** With the in-browser Whisper model, the audio never
  leaves the device.
- **Chrome's speech recognition** (the default before Whisper is downloaded) sends audio to Google's speech service,
  as all Web Speech recognition in Chrome does. Download the in-browser Whisper model to avoid that.
- **Gemini (optional)** receives only the child's first name, the score and the tricky words — never audio. The API
  key stays on the server.
- Stories are original; landing-page photos and the mascot images are AI-generated and illustrative.

## Where AI is used — and where it isn't

| Part | AI? | Details |
| --- | --- | --- |
| Speech-to-text | Yes | Chrome's Web Speech API, or Whisper `small` in the browser (transformers.js) |
| Scoring, levels, practice, health score | **No** | Deterministic, tested code — no model ever computes or changes a number |
| Spoken messages | No | The device's speech synthesis (Hindi voice) |
| Feedback wording | Optional | Gemini rephrases the facts; validated (Devanagari, the exact score, ≤ 60 words), else templates |
| New stories | Optional | Gemini, or Gemma in the browser; validated against the level's length, the practice words and a child-safe list |

## Configuration

All optional, server-side, read at request time (Vercel project settings, or `frontend/.env` for `npm run dev` and Docker):

| Variable | Default | |
| --- | --- | --- |
| `GEMINI_API_KEY` | — | Key from Google AI Studio (`LLM_API_KEY` also accepted); without it the app uses templates and bundled stories |
| `GEMINI_MODEL` | `gemini-3.8-flash` | Called with Google's SDK (`@google/genai`) |
| `GEMINI_THINKING_LEVEL` | `low` | `minimal`, `low`, `medium` or `high` (Gemini 3) |
| `GEMINI_TIMEOUT_SEC` | `15` | A failed or slow call falls back to templates and pauses AI calls for 30 s |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` | Absolute URLs for Open Graph images (build time) |
| `NEXT_OUTPUT` | — | `standalone` for the Docker image (set by the Dockerfile) |

## Testing

```bash
cd frontend
npm run lint && npm run typecheck
npm test            # Vitest: scoring fixtures, levels, mastery, dashboard, AI validators + routes, screens
npm run e2e         # Playwright against `next build && next start`
```

The E2E suite reads stories with a scripted voice (a fake `SpeechRecognition`) and runs a fake Gemini API
server in place of Gemini, so it needs no microphone and no key. CI runs all of it on every push
(`.github/workflows/ci.yml`).

## Deployment

### Vercel (recommended, free)

1. Import the repository in Vercel and set **Root Directory** to `frontend`. The framework (Next.js) and the build
   command (`npm run build`, webpack) are detected automatically.
2. Optional: add `GEMINI_API_KEY` under Settings → Environment Variables.
3. Deploy. The app works with no variables at all.

### Docker

`docker compose up --build` builds `frontend/Dockerfile` (Next.js standalone, `node server.js`, port 3000, health
check on `/api/frontend-health`).

### Hugging Face Space

See [`deploy/huggingface/README.md`](deploy/huggingface/README.md): the same Next.js image on port 7860; add a Space
secret `GEMINI_API_KEY` for Gemini.

## Known limitations

- **Data lives on one phone.** There are no accounts and no sync: a second phone, or clearing the browser's data,
  starts from zero.
- **Recognition quality depends on the browser.** Chrome's speech recognition varies for children's Hindi and needs a
  connection; the in-browser Whisper model is better and private but is a ~250 MB download and is slow on low-end
  phones (fastest with WebGPU).
- **The Hindi voice depends on the device.** Most Android phones have one; some desktops don't, in which case the
  text is shown and the app says so.
- Whisper may "correct" a misread word into the right one, which over-counts correct words. A verbatim Hindi model
  trained on children's speech would help.
- The reading-health score is a transparent heuristic for parents, not a validated assessment; the benchmarks quoted
  above are national context, not outcomes of Padho Bolo.
- The client still contains the code paths of the former server engine (live WebSocket, uploads, accounts). They are
  unused without a server and are covered by unit tests; removing them is a planned clean-up.

## Licences

- Code: [MIT](LICENSE) © 2026 Padho Bolo contributors (team Panther).
- Whisper (MIT), transformers.js (Apache-2.0), ONNX Runtime Web (MIT), Gemma (Gemma Terms of Use), Lucide icons (ISC),
  Baloo 2 and Noto Sans Devanagari (SIL OFL). Full list on the `/credits` page.
