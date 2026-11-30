# Padho Bolo — Build Brief (LEAD-owned, read-only for agents)

> **Historical note:** this brief describes the original Vite + React Router build. The web app now runs on
> Next.js 16 (App Router, `next build --webpack`, ESLint instead of oxlint, `NEXT_PUBLIC_API_URL` instead of
> `VITE_API_URL`); see the root README for the current stack, structure and run modes.

"Padho Bolo" (पढ़ो बोलो) — a voice-first Hindi reading coach for parents who cannot read well themselves. Hackathon prototype: ONE core flow, end to end, polished and reliable.

## PART A — PRODUCT

### The user
A low-literacy mother in India with an Android phone (Chrome). Her child is in Class 1–3 in a government school. She wants to help but can't tell whether her child read correctly. She can't read the screen, so every instruction and result must be SPOKEN in simple Hindi. The child reads the passage.

### Why this exists (context for copy and README)
- Teachers assess Oral Reading Fluency (ORF) manually with a stopwatch and paper.
- NIPUN Bharat targets: Class 2 → 45–60 words per minute; Class 3 → at least 60 wpm, read with meaning.
- Foundational Learning Study 2022 benchmark for Hindi: average 35–54 correct words per minute.
- Existing AI ORF tools (e.g. Wadhwani AI's Vaachan Samiksha, Google Read Along) serve schools, states and children. Padho Bolo serves the PARENT at home, by voice.

### The one core flow
1. Parent taps one big button → app speaks: "आज की कहानी तैयार है। बच्चे को फ़ोन दीजिए और बटन दबाइए।"
2. Child sees a grade-level Hindi passage and reads it aloud; audio is recorded.
3. Backend transcribes with Whisper (local, open-source), aligns word by word against the passage, computes correct words per minute (CWPM), accuracy, errors and long pauses.
4. App shows the result and SPEAKS warm feedback to the parent, e.g. "आज रिया ने 42 शब्द प्रति मिनट सही पढ़े। कल से 5 ज़्यादा। 'बाज़ार' और 'खिड़की' में दिक्कत हुई। कल इन्हें फिर पढ़ेंगे।"
5. Progress over time; parent can tap "इस हफ़्ते कैसा रहा?" to hear a weekly summary.

### Hard constraints (non-negotiable)
- Starts with `docker compose up` AND runs without Docker via documented commands, with NO API keys, secrets, .env requirements or paid services. All AI models are open-source and run locally.
- The LLM is OPTIONAL: if Ollama isn't reachable, fall back to Hindi templates automatically. The app must fully work without it.
- If the backend is unreachable, the frontend falls back to the browser Web Speech API (hi-IN) + client-side scoring (same algorithm).
- Children's audio is deleted immediately after transcription. Only text and scores are stored.
- The LLM NEVER computes scores. Scores come from deterministic code only.
- All reading passages are ORIGINAL (no textbook or published text).
- No photos of real children; use original flat SVG illustrations.
- Never present invented testimonials as real.

## PART B — TECH STACK

```
/contracts        shared API contract + scoring fixtures (owned by LEAD)
/backend          Python 3.11, FastAPI, faster-whisper, SQLModel + SQLite, httpx, pytest
/frontend         React + Vite + TypeScript (strict) + Tailwind + vite-plugin-pwa, Framer Motion, Recharts, Vitest
/docker-compose.yml, /.github/workflows, README.md, LICENSE (MIT)
```
- Speech-to-text: faster-whisper. Default WHISPER_MODEL=small, device=cpu, compute_type=int8. Support swapping to an IndicWhisper Hindi checkpoint (AI4Bharat Vistaar) converted to CTranslate2 via config.
- Optional LLM: Ollama, default model qwen2.5:3b.
- Database: SQLite via SQLModel (DATABASE_URL configurable so PostgreSQL can be used later with no code change).
- Speech output: browser speechSynthesis (hi-IN voice, rate 0.9).
- Audio: MediaRecorder (webm/opus) on the client → ffmpeg → 16 kHz mono WAV on the server.

### Scaffolding already in place (LEAD, Phase 0)
- `backend/.venv` (Python 3.11) with requirements-dev.txt installed. Run tests: `cd backend && .venv/bin/pytest`.
- `backend/app/schemas.py` = copy of `contracts/schemas.py` (LEAD-owned).
- `backend/tests/conftest.py` puts `backend/` on sys.path and defines `CONTRACTS` path.
- `frontend/`: Vite 8, React 19, TypeScript 7 (strict), Tailwind v4 via `@tailwindcss/vite` (CSS-first config: `@import "tailwindcss"; @theme {...}`), vite-plugin-pwa, Vitest 5 + jsdom + Testing Library + jest-dom + fake-indexeddb, react-router-dom 7, framer-motion, recharts, dexie, @fontsource/baloo-2, @fontsource/noto-sans-devanagari. Linter: oxlint (`npm run lint`).
- Aliases: `@contracts/*` → `/contracts/*`, `@/*` → `frontend/src/*`. `npm test` = `vitest run`. `npm run build` works.
- Agents must NOT run `git commit` — the LEAD commits.

## PART E — DESIGN SYSTEM & UI
(inspired by playful kids-education sites: warm cream backgrounds, soft blobs, hand-drawn doodles, wavy underlines, floating reward badges, stats rows and icon feature grids)

### Principles
- The parent cannot read: every screen has ONE main action, a big icon, colour meaning and spoken audio. Text supports; it is never the only signal.
- Warm, playful, encouraging. Feels like a picture book, not a test. Never say "fail".
- Never rely on colour alone: word status also uses icons / underline styles.

### Tokens (`contracts/design-tokens.json` → Tailwind theme)
- Background cream #FBF6EF; cards #FFFFFF and soft #F7EFE4
- Primary orange #F59E0B, hover #D97706, text on primary #1F1300
- Secondary periwinkle #8E9BFF; accents pink #F4A7C0, sunshine yellow #FAD565
- Ink #1E1B2E, muted #6B6880
- Word status: correct #22C55E + ✓; wrong #EF4444 + dotted underline; skipped #9CA3AF + strikethrough; check #F59E0B + wavy underline
- Bands: red #FDE2E2, yellow #FEF3C7, green #DCFCE7
- Radius: cards 24px, buttons pill; shadow 0 8px 24px rgba(30,27,46,0.08)
- Fonts: "Baloo 2" for headings/buttons (Hindi + Latin), "Noto Sans Devanagari" for the reading passage. Self-host (@fontsource), font-display: swap.
- 8px spacing grid; touch targets ≥ 64px; main action button 120px.
- Motion with Framer Motion, gentle; respect prefers-reduced-motion.

### Screens
1. Home: cream background, corner blobs (pink top-left, yellow bottom-right). Child avatar + name with a wavy underline. Huge orange circular mic/play button with a soft pulsing ring. Owl beside it with a speech bubble. Small "इस हफ़्ते" card with a mini sparkline. Replay speaker icon.
2. Read: centred white card, passage in 30px Noto Sans Devanagari, line-height 1.9. Pill buttons "शुरू करें" (orange, mic) / "रुकें" (periwinkle, stop). While recording: animated sound-wave bar and owl "listening".
3. Checking: owl with magnifying glass + bouncing dots, spoken "जाँच हो रही है…".
4. Result (reward moment): huge CWPM number in a circle coloured by band, label "शब्द प्रति मिनट". 2–4 floating pill badges around it ("+5 शब्द", "🔥 3 दिन", "⭐ नया रिकॉर्ड"). Light confetti only on improvement. Passage card with each word marked (colour + icon/underline) and an icon legend. Big "फिर से सुनें" and "अगली कहानी" buttons.
5. Progress: rounded card with a smooth periwinkle line chart, orange dots, doodle stars on record days. Big "इस हफ़्ते कैसा रहा?" speaker button.
6. Setup/consent: one question per screen; class choice as illustrated cards (1, 2, 3 pencils); animal avatars; all spoken.

### Landing page "/about" (for judges, NGOs, live link)
- Nav: owl logo + "पढ़ो बोलो / Padho Bolo", links (How it works, Impact, Privacy, GitHub), orange pill CTA "Try the demo".
- Hero: left — "A reading coach that talks to parents who can't read" with a wavy underline under "talks", subtext, CTAs "Try the demo" + "Watch 2-min video". Right — mother-and-child illustration in a big circle with floating badges ("+12 words", "42 WPM", "हिंदी") and doodles.
- Stats row with small source notes: NIPUN Bharat targets, FLS 2022 Hindi benchmark, "0 audio stored", "100% open-source models".
- How it works: 4 icon cards (Parent taps → Child reads → AI listens → App speaks).
- Why voice: split section with illustration + 3 short points.
- Privacy & tech cards: Whisper (open-source), local AI, audio deleted, no keys needed.
- Quote cards clearly labelled "Illustrative — pilot feedback coming soon".
- Dark footer #1E1B2E with links, GitHub, team.
- Responsive; Lighthouse accessibility ≥ 95.

## Cross-agent interface: decor components (Agent 4 builds, Agent 3 consumes)
Path `frontend/src/components/decor/index.ts` exports (all inline SVG, palette colours, respect `prefers-reduced-motion`):
```ts
<Blob color?: string; variant?: 1 | 2 | 3; className?: string />            // soft organic shape, absolutely-positionable via className
<Doodle type: "star" | "heart" | "squiggle" | "arrow" | "sparkle"; color?: string; size?: number; className?: string />
<WavyUnderline color?: string; className?: string>{children}</WavyUnderline> // inline wrapper drawing a wavy SVG line under children
<FloatingBadge color?: string; delay?: number; className?: string>{children}</FloatingBadge> // pill, gentle float
<Owl mood: "idle" | "listening" | "thinking" | "happy"; size?: number; className?: string />  // mascot "उल्लू दीदी"; "thinking" holds a magnifying glass
```
Illustrations: `frontend/src/assets/illustrations/index.ts` exports React components `HeroMotherChild`, `ChildReading` (props `{ className?: string }`).
Landing: `frontend/src/pages/landing/Landing.tsx` default export; Agent 3 routes `/about` to it (lazy). "Try the demo" links to `/?demo=1` (relative to Vite base).

## v2 changes (LEAD) — Hindi + English reading, cleaner visual style
1. **Bilingual reading coach.** Padho Bolo teaches reading in Hindi AND English (more Indian
   languages later). Each child has a `reading_language` ("hi" | "en"), chosen in Setup and
   switchable any time (Home + Settings). Passages, Whisper language, Web Speech language
   (hi-IN / en-IN), scoring bands and progress all follow the reading language. The parent's
   APP language (हिंदी / English UI + spoken voice) is a separate preference — a Hindi-speaking
   mother can coach a child who is reading English. See contracts/api.md v2 and scoring-spec v2.
   English passages are ORIGINAL, simple, Indian-context (names like Riya, Ravi, Meena; mango,
   train, monsoon, market, school), same word-count ranges per class as Hindi.
   Copy must never say "Hindi-only"; say "Hindi & English" and "more Indian languages coming".
2. **No floating decoration.** The user finds floating badges and scattered doodles "AI slop".
   Remove FloatingBadge clusters and doodles scattered around photos on the landing page; no
   bobbing/floating loops anywhere. Information pills that carry real data (e.g. "+5 शब्द",
   "🔥 3 दिन" on the Result screen) stay but are STATIC (gentle one-time entrance at most).
   Keep the restrained, premium direction: clean photo cards, typography, zig-zag ribbons,
   one-time scroll reveals.
