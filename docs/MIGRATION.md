# Frontend migration: Vite + React Router → Next.js 16 (App Router)

> **Update — Next.js only.** After the migration the FastAPI backend was removed. The app is now a single Next.js
> app: scoring, speech recognition, levels, practice mastery and the dashboard run in the browser (IndexedDB), and
> the only server code is three optional route handlers for Gemini wording (`src/app/api/ai/*`). Accounts, server
> Whisper, the Piper voice and the live WebSocket are gone; `contracts/` moved into `frontend/contracts/`. The
> sections below describe the Vite → Next.js step; anything about `NEXT_PUBLIC_API_URL`, `BACKEND_URL`, the backend
> E2E project or the Hugging Face two-process container is historical. See the README for the current setup.

The frontend in `frontend/` is now a Next.js 16 app (App Router, webpack build). It is the same
product with the same screens, scoring, copy, design tokens and backend API contract. The last Vite
version is tagged `vite-final`.

## What changed and why

| Area | Vite version | Next.js version |
| --- | --- | --- |
| Routing | React Router data router (`src/router.tsx`) | File routes: `src/app/(marketing)/**` and `src/app/(app)/**` |
| Router API in screens | `react-router-dom` | `@/lib/router`: the same `Link`, `NavLink`, `Navigate`, `useNavigate`, `useLocation`, `useParams` and `useBlocker`, built on `next/navigation` |
| Back guard ("पढ़ना रोकें?") | data-router blocker | `lib/navGuard.ts`. Installed from `src/instrumentation-client.ts` (before hydration) so it sees browser/hardware back before Next.js does |
| "Has in-app history?" | `history.state.idx` | a URL stack in `sessionStorage` (`padho-bolo:nav-stack`), reset on every fresh page load except a reload |
| `navigate(to, { state })` | kept in history | kept in memory for that URL. Lost on a full reload; every screen already refetches by id |
| Landing `/` | lazy client chunk inside the app shell | Server Component, statically generated. The navbar menu and the motion are small client islands; the hero text animates in CSS |
| App screens | client-rendered | client-rendered. `AppFrame` is loaded with `next/dynamic({ ssr: false })`, so IndexedDB, speech, workers and `localStorage` never run on the server |
| Backend URL | `VITE_API_URL` (default same-origin `/api`) | `NEXT_PUBLIC_API_URL`: empty = Browser mode with no requests; `/` = same origin (with `BACKEND_URL` rewrites, incl. the WebSocket); a URL = called directly |
| Fonts | `@fontsource/*` | `next/font/google` (Baloo 2, Noto Sans Devanagari), exposed as CSS variables |
| Images | `<img>` | `next/image` on the landing page (priority on the hero only) |
| PWA | `vite-plugin-pwa` | Metadata API manifest (`app/manifest.ts`) + Serwist (`app/sw.ts`). Backend calls (`/api/*` on any origin) and model downloads are never cached |
| Error boundary | route `errorElement` | `app/(app)/error.tsx` (same owl screen) + `app/global-error.tsx` for crashes in the frame itself |
| 404 | `*` route | `app/not-found.tsx` (same owl screen inside the app shell) |
| Redirects | `<Navigate>` routes | `next.config.ts`: `/about → /`, `/progress → /dashboard`, `/consent → /welcome`, `/?demo=1 → /home?demo=1` (not `demo=0`/`false`) |
| Lint | oxlint | ESLint (`eslint-config-next`) |
| Unit tests | Vitest | Vitest, unchanged (in tests `@/lib/router` is aliased to `src/test/router-adapter.tsx`, i.e. plain react-router) |
| E2E | Playwright against `vite` dev + proxy | Playwright against `next build && next start`: a backend project (ASR_MOCK) and a Browser-mode project |
| Hosting | nginx image, GitHub Pages | Vercel (zero env vars), Next.js standalone Docker image, Hugging Face Space (Next.js + FastAPI in one container) |

`lib/` was not reshuffled into new folders. Moving ~40 modules would only have churned imports;
the existing grouping (`lib/audio`, `lib/live`, `lib/browserAI`, …) maps onto the target layout as
shown below.

## File map

| Vite (`frontend/src`, tag `vite-final`) | Next.js (`frontend/src`) |
| --- | --- |
| `main.tsx`, `App.tsx` | `app/layout.tsx` (fonts, metadata, `<html lang="hi">`), `components/app/AppFrame.tsx` (Query client, `AppProvider`, shell; also re-opens enabled in-browser models) |
| `router.tsx` | `app/(app)/*/page.tsx` (one per route, same guards) · test copy: `test/routes.tsx` |
| `index.css` | `app/globals.css` (same tokens; font variables from `next/font`; CSS hero entrances) |
| `pages/landing/*` | `components/marketing/*` (+ `LandingNav.tsx`, `cssMotion.tsx`, `shared.ts`) → `app/(marketing)/page.tsx` |
| — | `app/(marketing)/credits/page.tsx` |
| `pages/*.tsx` | `components/app/screens/*.tsx` |
| `pages/Waiting.tsx` | removed (it was only a re-export of `Splash`) |
| `components/shell/*` | `components/app/shell/*` (`AppShell` takes `children` instead of `<Outlet/>`; `useBackGuard` uses `useBlocker`; `useGoBack` uses `canGoBack()`) |
| `components/shell/LazyScreens.tsx` | same file, minus the landing page (Next.js splits per route) |
| `components/{decor,dashboard,learn,live,account,avatars,page}`, `components/*.tsx` | unchanged paths (decor components marked `"use client"`) |
| `lib/scoring.ts` | `lib/scoring.ts` (unchanged; shared fixtures test passes) |
| `lib/tts.ts`, `lib/recorder.ts`, `lib/webspeech.ts`, `lib/audio/*`, `lib/live/*` | unchanged paths. Worklet still served from `public/worklets/pcm-capture.js` |
| `lib/browserAI/*` (Whisper/Gemma worker) | unchanged; `new Worker(new URL("./worker.ts", import.meta.url))` bundled by webpack |
| `lib/db.ts`, `lib/service.ts`, `lib/practice*.ts`, `lib/sessions.ts`, `lib/sync.ts`, `data/*` | unchanged paths |
| `lib/api.ts` | same; `API_BASE` from `NEXT_PUBLIC_API_URL`, `HAS_BACKEND` |
| `state/sync.ts` | `import.meta.glob` → plain dynamic `import()` |
| `i18n/*`, `hooks/*`, `assets/*`, `state/*` | unchanged |
| — | `lib/router.tsx`, `lib/navGuard.ts`, `instrumentation-client.ts`, `app/sw.ts`, `app/manifest.ts`, `app/api/frontend-health/route.ts`, `components/app/BootSplash.tsx` |
| `public/*` | `public/*` (+ `icons/icon-192.png`, `icons/icon-512.png` for installability) |
| `e2e/01–07` | `e2e/01–07` (unchanged), `e2e/08-back-guard.e2e.ts`, `e2e/browser-mode.e2e.ts` |

## Parity checklist

Status at the end of the migration. ✅ verified · ⚠️ verified with a caveat · ➖ not applicable.

| | Check | How it was verified |
| --- | --- | --- |
| ✅ | `/` renders server-side with no app shell; CTAs and anchor links work; `/about` → `/` | static prerender in `next build`; E2E 07 |
| ✅ | `/start` routes first-time and returning users (register / welcome / setup / home) | E2E 07, Browser-mode E2E |
| ✅ | Sidebar (desktop), icon rail (tablet), bottom nav (phone); back buttons and browser back; refresh on every route | E2E 01, 02, 06; screenshots at 360, 1280 and 2560 px |
| ✅ | "पढ़ना रोकें?" on browser back/forward, the top-bar back and sidebar links while recording; "हाँ" always leaves (also with slow history traversal) | E2E 08 (real Next.js router, 5 specs) + unit tests |
| ✅ | The top-bar back never leaves the app (fresh page loads start a new in-app history; a reload keeps it) | E2E 08 |
| ⚠️ | Browser mode on a Vercel-like build (no env vars): IndexedDB data, bundled stories, zero `/api` requests; in-browser Whisper worker starts and downloads the model | Browser-mode E2E; the Whisper worker was checked manually (model download starts, no errors). A full in-browser transcription was not run in CI (250 MB model) |
| ✅ | Backend mode: WebSocket live highlighting, final score from FastAPI, offline fallback | E2E 01, 03, 05 (ASR_MOCK) through Next.js rewrites |
| ✅ | `?demo=1` with no backend and no mic | E2E 04, Browser-mode E2E |
| ✅ | Result, practice, level-up, dashboard, dashboard/all, settings with real data | E2E 01, 02, 05 + unit tests |
| ➖ | StoryWeaver attributions | the stories are original to Padho Bolo; `/credits` lists the real third-party licences instead |
| ✅ | Story selection prefers difficult words, never repeats recent stories | unchanged code; unit tests |
| ✅ | Hindi TTS on key screens; one listen button per screen | unchanged code; unit tests |
| ✅ | No SSR/hydration errors; no console errors | headless runs over every route at 3 sizes; Browser-mode E2E asserts no console errors |
| ✅ | PWA manifest with 192/512 icons and a service worker | `next build` output (`/manifest.webmanifest`, `public/sw.js`) |
| ✅ | Lighthouse (mobile): landing performance 100, accessibility 100; app pages accessibility 100 | Lighthouse 13.6 against `next start` |
| — | `docker compose up`, CI, README | see the deploy section of the README |

## Known differences from the Vite version

- Location state passed with `navigate(…, { state })` survives in-app navigation but not a full
  page reload. React Router kept it in `history.state`; no screen depends on it after a reload.
- `NEXT_PUBLIC_API_URL` is inlined at build time. Pointing a build at a different backend needs a
  rebuild (same as `VITE_API_URL` before).
- With no backend configured, the app never contacts `/api`. The Vite build tried same-origin
  `/api` first and fell back after it failed.
- `docker compose up` builds the web app with `NEXT_PUBLIC_API_URL=http://localhost:8000`, so the browser
  calls the backend directly. That works on the host machine; for a phone or tablet on the LAN (or an
  HTTPS tunnel) build with `NEXT_PUBLIC_API_URL=/ BACKEND_URL=http://backend:8000` (one origin, as nginx gave before).
- GitHub Pages hosting is gone. Use Vercel, or Docker / the Hugging Face Space for full mode.
