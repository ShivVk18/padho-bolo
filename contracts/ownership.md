# v3 build: who owns what, and the seams between agents (LEAD)

> **Historical note:** this brief describes the original Vite + React Router build. The web app now runs on
> Next.js 16 (App Router, `next build --webpack`, ESLint instead of oxlint, `NEXT_PUBLIC_API_URL` instead of
> `VITE_API_URL`); see the root README for the current stack, structure and run modes.

Read first: `docs/AUDIT.md`, `contracts/api.md` (v3 section at the end), `contracts/types.ts`, `contracts/routes.md`,
`contracts/ws-protocol.md`, `contracts/build-brief.md` (original hard rules + design system).

## Ground rules for every agent
1. **Same working tree, four agents in parallel.** Edit only files you own (below). New files go inside your own areas.
   If you need a change in someone else's file or in a contract, **don't make it**. Work around it and put it in your final report
   under "Contract / cross-agent requests". Exceptions: you may **append** a code to `backend/app/routes/errors.py` `MESSAGES`,
   and the exceptions listed per agent below.
2. **Git: commit, NEVER push.** Commit after each coherent feature (several commits per agent is expected).
   Stage only your own paths: `git add <paths>` (never `git add -A` / `git add .` / `git commit -a`). Never `stash`, `reset`, `checkout --`,
   `rebase` or `amend`. If `.git/index.lock` exists, wait a few seconds and retry. Message style: `feat(live): …`, `feat(learn): …`,
   `feat(nav): …`, `feat(dash): …`, `test(e2e): …`, `docs: …`. End every commit message with
   `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
3. **No new npm dependencies.** Already installed: react 19, react-router-dom 7, @tanstack/react-query 5, zustand 5, framer-motion,
   recharts 3, dexie 4, @playwright/test, vitest, testing-library, fake-indexeddb. Backend: no new pip packages (numpy comes with faster-whisper).
   If something is truly missing, report it.
4. **Tests.** Backend: `cd backend && .venv/bin/python -m pytest -q`. Shared fixtures are in `tests/conftest.py`
   (`client`, `engine`, `fake_asr`, `audio_files`, `tmpdirs`) and helpers in `tests/helpers.py` (`make_child`, `words_for`, `assess`).
   Frontend: `cd frontend && npx vitest run <files>`, `npx tsc -b`, `npm run lint`. Use `src/test/fixtures.ts` (`testHealth()`).
   Another agent's half-finished work may break the full suite for a while. Fix only your own failures, and mention others in the report.
5. **Ports (avoid collisions):** A1 backend 8101 / vite 5101, A2 8102 / 5102, A3 8103 / 5103, A4 8104 / 5104 (Playwright: 8104 / 5104).
   Use `VITE_PROXY_TARGET=http://localhost:810x npx vite --port 510x`. Use your own SQLite file under `/tmp/padho-<agent>.db`
   (`DATABASE_URL=sqlite:////tmp/padho-a1.db`). With no real mic, use `ASR_MOCK=1`.
   Whisper `base` and `small` are already in the HF cache on this machine.
6. **Hard rules** (unchanged): no API keys or secrets; AI is local and open-source (faster-whisper, optional Ollama, with a template fallback);
   **scores come only from deterministic code**; children's audio is deleted right after transcription (WS: memory only);
   every parent-facing screen **speaks** its key message in simple Hindi (`useSpeakOnEnter`, `SpeakerButton`, `NoVoiceNote`) with big icons,
   and text is never the only signal; keep the design system (`contracts/design-tokens.json`: cream #FBF6EF, orange #F59E0B,
   periwinkle #8E9BFF, pink #F4A7C0, yellow #FAD565, ink #1E1B2E, Baloo 2 + Noto Sans Devanagari, decor components, owl).
   Touch targets ≥ 64 px for primary actions, ≥ 48 px otherwise; aria-labels on every icon button; respect `prefers-reduced-motion`.
7. **Refactor, don't rewrite** working parts (scoring, audio privacy, feedback, TTS, decor, landing).
8. End with a report: changed files, how to run, tests passing (with counts), open issues, and cross-agent requests.

## File ownership

| owner | backend | frontend / other |
| --- | --- | --- |
| **LEAD** | `contracts/**`, `app/models.py`, `app/db.py`, `app/config.py`, `app/schemas.py`, `app/main.py`, `app/attempt_service.py`, `app/scoring.py` (frozen), `app/routes/{assess,attempts,children,common,errors,health,progress}.py`, `tests/{conftest,helpers,test_v3_foundation}.py` | `contracts/types.ts`, `src/test/fixtures.ts`, `docs/AUDIT.md` |
| **A1 nav & shell** | — | `src/App.tsx`, `src/main.tsx`, `src/router.tsx` (new), `src/components/shell/**` (incl. the `screenMeta.ts` and `useBackGuard.ts` seams), `src/components/Layout.tsx`, `src/state/**`, `src/lib/{api,mode,prefs,queryKeys}.ts`, `src/lib/queries.ts` (new), `src/lib/service.ts` (**everything except the three `assess` implementations**), `src/pages/{Consent,Welcome,Setup,Children,Result,NotFound,Waiting,ProgressPage}.tsx`, `src/i18n/{index,hi,en}.ts` (base strings) + `src/i18n/areas/shell.ts`, `vite.config.ts`, `src/test/{screens,demo-flow}.test.tsx` + your new tests |
| **A2 real-time voice** | `app/live.py` (new), `app/routes/ws.py`, `app/asr.py` (add the live model + array transcription; keep `transcribe(wav_path, language, expected_text, mode)`, `mock_words`, `status`, `live_status`/`set_live_status`), the `lifespan` in `app/main.py` (only to start/stop live loading), `tests/test_live*.py`, `tests/test_ws*.py` | `src/lib/audio/**`, `src/lib/live/**`, `src/lib/sessions.ts`, `src/lib/sync.ts`, `src/lib/{recorder,webspeech,db}.ts`, the `assess` implementations in `src/lib/service.ts`, `src/pages/{Read,Checking}.tsx`, `src/components/live/**`, `src/components/WordMarks.tsx`, `src/data/demo.ts`, `src/i18n/areas/voice.ts`, `public/worklets/**` |
| **A3 learning loop** | `app/levels.py`, `app/practice.py`, `app/passages.py`, `app/seed/passages.py`, `app/routes/{practice,level,passages}.py`, `tests/test_{levels,practice,passages,seed}*.py`; may update the passage-rotation tests in `tests/test_api.py` | `src/pages/{Home,Practice}.tsx`, `src/components/learn/**` (incl. the `LevelUpCelebration` and `LevelPath` seams), `src/data/passages.ts`, `src/lib/practice*.ts`, `src/i18n/areas/learn.ts` |
| **A4 dashboard, E2E, docs** | `app/dashboard.py`, `app/routes/dashboard.py`, `tests/test_dashboard*.py` | `src/pages/{Dashboard,DashboardAll,Settings}.tsx`, `src/components/dashboard/**`, `src/i18n/areas/dash.ts`, `frontend/e2e/**`, `frontend/playwright.config.ts`, `package.json` (scripts only), `docker-compose.yml`, `frontend/nginx.conf`, `backend/Dockerfile`, `frontend/Dockerfile`, `.github/workflows/**`, `README.md`, `docs/**` (not AUDIT.md) |

## Frontend seams (already exist as LEAD stubs, so everyone can import them today)
- **`useApp()`** (`src/state/context.ts`, A1). Agents 2–4 may rely on these fields, and A1 must keep them working:
  `child: Child | null`, `children`, `prefs` (`lang`, `rate`), `say(text)`, `mode`, `demo`, `backend: Backend`, `health`.
  A1 adds `connection: "online" | "starting" | "offline" | "demo"`, `selectChild(id)` and `removeChild(id)`.
- **`Backend`** (`src/lib/service.ts`) gained `getPassage(id)` and `getAttempt(attemptId)`. `api` (`src/lib/api.ts`) has every v3 endpoint:
  `getChild`, `getPassage`, `getAttempt`, `importAttempt`, `practiceWords`, `practice`, `level`, `dashboard`, `overview`, `assess(…, {clientAttemptId, liveSessionId})`, and `wsUrl(path)`.
- **TanStack Query** (A1 mounts `QueryClientProvider` in `App.tsx`). Keys live in `src/lib/queryKeys.ts` (`qk.*`). After any saved attempt
  or practice result call `invalidateAfterAttempt(queryClient, childId)`. Tests that render screens wrap them in their own `QueryClientProvider`.
- **Shell**: pages do **not** draw their own back button or top bar. They call `useScreenMeta({ title, speak })`
  (`src/components/shell/screenMeta.ts`). The shell's top bar shows the title plus a replay speaker that says `speak`. During the transition,
  `<Layout>` stays exported (A1 turns it into a header-less content wrapper), so pages that still wrap themselves in `<Layout>` keep working.
- **Back guard**: `useBackGuard({ when: recording, onConfirmLeave })` (`src/components/shell/useBackGuard.ts`, A1 implements, A2 calls).
- **Starting a story**: anyone (Home, Practice end, Result "next story") does `const p = await backend.nextPassage(child); navigate(\`/read/${p.id}\`)`.
- **Live session → result** (A2): Read creates `sessionId = crypto.randomUUID()` and registers the pending promise in `src/lib/sessions.ts`,
  then `navigate(\`/checking/${sessionId}\`, { replace: true })`. Checking awaits it, does `queryClient.setQueryData(qk.attempt(id), result)` +
  `invalidateAfterAttempt`, then `navigate(\`/result/${id}\`, { replace: true })`. Here `id` is the server attempt id, `local-<n>` or `demo-1`.
- **Result** (A1) loads `qk.attempt(attemptId)` via `backend.getAttempt` (refresh-safe) and renders
  `<LevelUpCelebration childName level attemptId />` (A3) when `result.level_change?.direction === "up"`.
- **Level path**: `<LevelPath level progress compact? />` (A3) is used on Home (A3) and in the Dashboard header (A4).
- **Offline fallback** (A1 + A2): A1 caches the server children list in localStorage (`padho-bolo:children-cache`). When offline, the
  `local` engine lists those cached children (falling back to Dexie children only if no server child was ever known) and serves bundled passages.
  A2's local `assess` stores the attempt in Dexie with `client_attempt_id`, the recognised words, passage text and grade, and `pending_sync`
  (only for children that came from the server cache). It returns `attempt_id` and the route id `local-<n>`. A2's `src/lib/sync.ts`
  exports `syncPending(): Promise<{ synced: number }>` (POST `/api/attempts/import`). A1 calls it on app start when online and on every
  offline → online transition, then invalidates queries.
- **i18n**: add strings only to your own `src/i18n/areas/<area>.ts` (`shell` A1, `voice` A2, `learn` A3, `dash` A4), both `…Hi` and `…En`.
  Prefix keys with your area to avoid clashes (`nav_…`, `live_…`, `learn_…`, `dash_…`).

## Backend seams
- `app.attempt_service.finalize_attempt(session, child, passage, words, *, duration_override_sec, client_attempt_id, source, started_at)`:
  the only way to save an attempt (A2's WS final pass uses it with `source="live"`, in a worker thread with its own `Session(db.engine)`).
- `app.levels.{get_level, level_info, apply_attempt}`: the stubs keep everyone at level 1. A3 implements them, and `finalize_attempt` already calls `apply_attempt`.
- `app.practice.{practice_words, check_word}`, `app.dashboard.{build_dashboard, build_overview}`: stubs with fixed signatures.
- Routers are already registered in `app/main.py`: `routes/{practice,level,dashboard,ws}.py` each export an empty `router` to fill in.
- `asr.transcribe(wav_path, language, expected_text=None, mode="final")`; `asr.mock_words(text, duration_sec, mode, language)` (ASR_MOCK).
- Settings already exist (`app/config.py`): `ASR_MOCK`, `LIVE_ENABLED`, `LIVE_WHISPER_MODEL`, `LIVE_INTERVAL_SEC`, `LIVE_WINDOW_SEC`,
  `MAX_LIVE_SESSIONS`, `WS_IDLE_TIMEOUT_SEC`, `WS_START_TIMEOUT_SEC`, `SILENCE_STOP_SEC`, `MAX_AUDIO_SEC`.
- Tables: `ChildLevel`, `PracticeStat`, plus the new `Attempt`/`Passage` columns (`app/models.py`). Seeding: `app.seed.passages.seed_passages`
  (A3 must make it upsert-by-text, so existing databases also get the new 45 Hindi passages with levels).
