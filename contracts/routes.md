# Frontend route map (v3, owned by LEAD)

React Router v7 data router (`createBrowserRouter`), basename = `import.meta.env.BASE_URL`.

| path | screen | owner | shell |
| --- | --- | --- | --- |
| `/` | **landing page** for everyone (own marketing layout, no app chrome); `/?demo=1` → `/home?demo=1` | LEAD | — |
| `/start` | redirect: no consent → `/welcome`; no child → `/setup`; else `/home` (always `replace`) | LEAD | — |
| `/welcome` | consent (first run only; with consent given → redirect `/start`) | A1 | top bar, no bottom nav |
| `/setup` | add a child (name, class, avatar, reading language) | A1 | top bar (back → `/children` if any child exists, else none) |
| `/children` | choose / add / remove children | A1 | top bar + bottom nav |
| `/home` | child's home: big read button, level path, today's suggestion | A3 | **no top bar**, bottom nav |
| `/read/:passageId` | reading screen with live highlighting | A2 | top bar, **no bottom nav**, back intercepted while recording |
| `/checking/:sessionId` | processing (always entered with `replace`) | A2 | top bar, **no bottom nav** |
| `/result/:attemptId` | result. Refresh-safe: loads by id | A1 (+A3 level-up overlay) | top bar + bottom nav |
| `/practice` | practise difficult words | A3 | top bar + bottom nav |
| `/dashboard` | selected child's progress dashboard | A4 | top bar + bottom nav |
| `/dashboard/all` | all-children overview (tutor / volunteer) | A4 | top bar + bottom nav |
| `/settings` | language, speech rate, server status, delete data | A4 | top bar + bottom nav |
| `/about` | redirect → `/` (old links) | LEAD | — |
| `/progress` | legacy → `<Navigate to="/dashboard" replace>` | A1 | — |
| `/consent` | legacy → `/welcome` (replace) | A1 | — |
| `*` | friendly 404: owl + big "घर जाएँ" → `/home` | A1 | top bar |

## Ids in the URL
- `:passageId`: a number. Server passages are fetched with `GET /api/passages/{id}`; offline, bundled passages (ids ≥ 100) come from `src/data/passages.ts`; demo uses `demo-1`.
- `:sessionId`: a client-generated uuid (`crypto.randomUUID()`), sent to the server as `session_id`. Its pending result lives in `src/lib/sessions.ts` (module memory). A refresh on `/checking/:id` with no pending session → `replace` to `/home`.
- `:attemptId` is a string:
  - `"123"`: server attempt, `GET /api/attempts/123`
  - `"local-7"`: IndexedDB attempt (offline, not yet synced; after sync the app may `replace` to the server id)
  - `"demo-1"`: bundled demo result

## Back behaviour
- **Top-bar back** (64 px, ← + owl): `navigate(-1)` if there is in-app history (`window.history.state?.idx > 0`). Otherwise it goes to the logical parent:

  | route | parent |
  | --- | --- |
  | `/result/*`, `/practice`, `/dashboard`, `/settings`, `/children`, `/read/*`, `/checking/*`, `404` | `/home` |
  | `/dashboard/all` | `/dashboard` |
  | `/setup` | `/children` |

  It never leaves the app and never shows a blank page.
- `/checking/:id` and every redirect use `replace`. Read → Checking and Checking → Result use `replace`, so back from Result goes to Home (or wherever Read was opened from), never to the spinner or a finished Read.
- While recording on `/read`, back (button, browser or Android hardware) is intercepted. The app speaks and shows "पढ़ना रोकें?" with हाँ / नहीं. हाँ → cancel the session (`{"type":"cancel"}`) and go back. Hook: `useBackGuard` in `src/components/shell/useBackGuard.ts`.

## Navigation chrome (responsive)
Phones (< 768px): bottom tabs (below). Tablets (768–1023px): 80px icon rail. Desktops (≥ 1024px): 264px sidebar + 72px top bar; `/read` and `/checking` collapse the sidebar to the rail (focus mode). The landing page `/` never shows app chrome.

### Bottom tabs (phones only)
घर `/home` 🏠 · अभ्यास `/practice` ⭐ · प्रगति `/dashboard` 📈 · सेटिंग `/settings` ⚙️. The active tab is orange (`#F59E0B`). Hidden on `/read/*`, `/checking/*`, `/welcome`, `/setup` (first run), `/` (landing).

## State
The selected child id lives in app state **and** is persisted (localStorage `padho-bolo:prefs` → `childId`), so a refresh on any route keeps the same child. The last known server children list is cached in localStorage (`padho-bolo:children-cache`), so the offline fallback keeps the same child ids.
