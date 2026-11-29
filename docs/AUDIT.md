# Padho Bolo — Audit before "finish it end to end" (2026-11-29)

Baseline commit: `cd582f2` (v2 Hindi + English). Everything below was run on that commit.

## What was run

| Check | Result |
| --- | --- |
| `backend: pytest -q` | **8 failed / 95 passed**. All 8 failures are in `tests/test_api.py` and are stale v1 fixtures: `fake_asr.transcribe(wav_path)` lacks the v2 `language` argument, and the child shape assertion lacks `reading_language`. The production code is fine. |
| `frontend: npm test` (Vitest) | 90 / 90 pass |
| `frontend: npm run lint` (oxlint) | clean |
| `frontend: npm run build` | **FAILS** at `tsc -b`: the test fixtures (`libs.test.ts`, `screens.test.tsx`) are missing the v2 fields `language`, `reading_language` and `feedback_text_en`, and the `AppState` mock lacks `setReadingLanguage`. Docker image build fails for the same reason. |
| Backend smoke test (`uvicorn`, curl) | `/api/health`, `POST/GET /api/children` and `/api/passages/next` work. `GET /api/children/{id}` → 405; `/practice`, `/level`, `/dashboard` and `/api/dashboard/overview` → 404 (not built). |
| Tooling on the dev machine | Docker OK; Playwright Chromium cached; Whisper `base` and `small` are in the HF cache; ffmpeg and Ollama are installed. |

## Mapped to the five reported problems

### 1. Navigation is broken / dead ends
- Routes are `/`, `/consent`, `/setup`, `/read`, `/checking`, `/result`, `/progress`, `/settings` and `/about`. None of them carry ids: `/read`, `/checking` and `/result` depend on in-memory context (`passage`, `assessing`, `result`).
  - **Refreshing `/result` or `/checking` bounces to `/`**, losing the result. Refreshing `/read` loads a *different* story.
- **No back button** on Home, Read, Checking, Result or Progress. Only Settings has a small text "← पीछे" (`navigate(-1)`). Opening Settings from a deep link and pressing it leaves the app.
- No bottom navigation. Practice and dashboard screens do not exist.
- The `*` route silently redirects to `/`; there is no friendly 404.
- There is no way to switch, add or remove children after setup. `Setup` always creates a new child. There is no `/children` screen.
- `/checking` is pushed with `replace` from Read (good), but Result → "next story" pushes `/read`, so browser back from Read returns to an old in-memory Result.
- No error boundary: any render error blanks the app.
- No route guard for "consent → setup → home" beyond the `Gate` component, and `/settings` and `/consent` are reachable in odd orders (Settings' delete → `/consent`).
- Plain `<BrowserRouter>`, not a data router.

### 2. Real-time voice is not ready
- The server path records a whole MediaRecorder blob and uploads it to `POST /api/assess` after stop. **Nothing happens live.** There is no WebSocket route, no AudioWorklet, no PCM streaming and no live highlighting.
- The browser Web Speech fallback gets interim results but only uses them for an "activity" level; it does not highlight words.
- There is no `LIVE_WHISPER_MODEL`, no session manager and no concurrency limits.
- No `ASR_MOCK`: E2E tests cannot run without a real Whisper model.

### 3. Learning loop is not ready
- `WordStat` is collected on every attempt, but **there is no practice endpoint or screen**, and no `PracticeStat` or mastery.
- **There are no levels.** Passage choice rotates seeds by grade only. Seed bank: 9 Hindi + 9 English (3 per class, one difficulty each), against the 45 Hindi needed (3 per level × 5 levels × 3 classes).
- LLM story generation exists (Hindi + English, validated, blocklisted) but is not level-aware. Rotation avoids only the last passage, not the last 2.
- No level-up moment. Home has no level path and no daily suggestion.

### 4. Frontend not properly connected to the backend
- The API client (`lib/api.ts`) is typed and solid (timeouts, contract errors, health polling), but has no caching, retries or skeletons (no TanStack Query).
- **The offline fallback uses a separate IndexedDB world**: different children, different ids, never synced. When the server comes back, attempts made offline are invisible to it.
- The mode logic (`lib/mode.ts`) hard-switches between "server" and "browser" storage, so the selected child changes when connectivity changes.
- `/api/health` lacks `db`, `status`, `uptime_sec` and model names, so Settings cannot show server status.
- There is no `GET /api/children/{id}` and no way to fetch an attempt by id.
- Vite proxy and nginx proxy plain HTTP only. No WebSocket upgrade headers.

### 5. No proper dashboard
- `ProgressPage` shows a sparkline-style chart of the last 7 attempts plus a spoken weekly summary. There are no KPIs, benchmark band, error mix, calendar, difficult-word chips, recent-attempt links, reading-health score or all-children overview.
- No dashboard endpoints.

## What works and must be kept
- **Scoring** (`app/scoring.py` + `src/lib/scoring.ts`): deterministic, identical in Python and TypeScript, fixture-tested (`contracts/scoring-fixtures.json`). Do not change the algorithm.
- **Audio privacy**: `app/audio.prepared_audio` deletes the temp dir in `finally`.
- **Feedback**: Hindi and English templates plus optional, validated Ollama output (`app/feedback.py`).
- **Passage validation and blocklist** (`app/passages.py`).
- **Design system**: tokens (`contracts/design-tokens.json`), decor (Blob, Doodle, FloatingBadge, Owl, WavyUnderline, Mascot), avatars, `ui.tsx` (Pill, SpeakerButton, OwlSays, NoVoiceNote, SoundWave), WordMarks, Confetti, and the Landing page.
- **TTS** (`lib/tts.ts`): Hindi voice detection, `NoVoiceNote` text fallback, `useSpeakOnEnter`.
- **i18n**: Hindi plus English parent UI; reading language per child (v2).
- **Demo mode** (`?demo=1`, long-press on the logo).
- **Docker compose** (backend + nginx frontend + optional Ollama profile), CI (pytest, lint, vitest, build), GitHub Pages workflow.

## Plan
See `contracts/` (v3) for the shared contracts and `contracts/ownership.md` for which agent owns which files. Phase 0 (LEAD) also:
- fixes the stale tests and the broken build
- adds the new tables and columns, `ASR_MOCK`, the extended health check, `GET /children/{id}` and `GET /attempts/{id}`
- adds a shared `attempt_service.finalize_attempt()` used by upload, WebSocket and offline sync
- creates stubs for every cross-agent module, so the four agents can work in parallel without blocking each other
