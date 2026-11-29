# Padho Bolo — API Contract (v3: live reading, learning loop, dashboard; on top of v2 Hindi + English)

> **v3 changes are in the section "v3 additions" at the end. Where it conflicts with v2 text above it, v3 wins.**

v2 adds reading languages. Two different "languages" exist and must not be confused:
- **reading language** (`ReadingLanguage = "hi" | "en"`): the language the CHILD is learning to read.
  Stored per child, switchable any time; passages, ASR and CWPM bands follow it.
- **app language**: the language the PARENT hears/sees the interface in (frontend preference only).
  The backend therefore returns feedback in both Hindi and English; the app speaks the one
  matching the parent's app language. A Hindi-speaking parent can coach an English reader.

Owned by LEAD. Mirrored exactly by `contracts/types.ts` (frontend) and
`contracts/schemas.py` (backend). All JSON keys are snake_case. All paths are under `/api`.
No authentication, no API keys.

## Endpoints

### `GET /api/health`
```
200 → Health (v3 — see "v3 additions")
```
Always 200 while the process is up (even if Whisper is still loading).
The frontend treats the backend as usable only when `whisper == "ready"`.

### `POST /api/children`   (JSON body)
```
body  ChildCreate { name: string (1–40 chars, trimmed), grade: 1 | 2 | 3, avatar: string (1–32 chars, e.g. "lion"),
                  reading_language?: "hi" | "en" (default "hi") }
201 → Child { id: int, name: string, grade: 1|2|3, avatar: string, reading_language: "hi"|"en", created_at: string (ISO-8601 UTC) }
```

### `GET /api/children`
```
200 → Child[]          (ordered by id ascending)
```

### `PATCH /api/children/{id}`   (JSON body, all fields optional)
```
body  ChildUpdate { name?: string, grade?: 1|2|3, avatar?: string, reading_language?: "hi"|"en" }
200 → Child
404 → Error (code "child_not_found")
```

### `DELETE /api/children/{id}`
```
200 → { deleted: true }   deletes the child, all attempts and word stats
404 → Error (code "child_not_found")
```

### `GET /api/passages/next?child_id={id}&language={hi|en}`
```
200 → Passage { id: int, grade: 1|2|3, language: "hi"|"en", text: string, source: "seed" | "generated" }
404 → Error (code "child_not_found")
```
`language` is optional and defaults to the child's `reading_language`.
Never returns the same passage as the child's last attempt in that language when an alternative exists.
Seeds: 9 original passages per language (3 per class).

### `POST /api/assess`   (multipart/form-data)
```
fields  audio: file (webm/opus, ogg, wav, mp4/m4a; ≤ 10 MB; ≤ MAX_AUDIO_SEC seconds)
        child_id: int
        passage_id: int
200 → AssessResult {
  attempt_id: int,
  language: "hi" | "en",                    // = the passage's language (drives Whisper + bands)
  transcript: string,                       // recognised words joined by single spaces
  word_results: WordResult[],               // one per expected passage word, passage order
  insertions: int,
  correct: int, total: int,
  cwpm: int, accuracy: float (0..1, 3 dp), duration_sec: float (2 dp),
  long_pauses: LongPause[],
  difficult_words: string[],                // max 5
  band: "red" | "yellow" | "green",
  change_vs_last: int | null,               // cwpm − previous attempt's cwpm for this child IN THIS LANGUAGE; null on first
  feedback_text_hi: string,                 // spoken to a Hindi-app parent
  feedback_text_en: string,                 // spoken to an English-app parent (template, deterministic)
  feedback_source: "llm" | "template"       // source of feedback_text_hi
}
WordResult { word: string, status: "correct" | "wrong" | "skipped" | "check", heard?: string }
LongPause  { before_word: string, gap_sec: float }

400 → Error code "audio_too_large" | "audio_too_long" | "audio_invalid" | "no_speech"
404 → Error code "child_not_found" | "passage_not_found"
503 → Error code "asr_loading"   (Whisper still loading)
      | "asr_error"                (Whisper failed to load; health reports whisper "error")
```
`no_speech` is NOT used for an empty transcript — an empty transcript returns 200 with
all words `skipped` and cwpm 0 (the frontend then asks the child to try again).
`no_speech` is reserved for audio ffmpeg can decode but that has zero length.

Audio is deleted from disk immediately after transcription (always, including on error).

### `GET /api/children/{id}/progress?language={hi|en}`
```
200 → Progress {
  language: "hi" | "en",        // the language these numbers are for (defaults to the child's reading_language)
  attempts: AttemptSummary[],   // last 7 in that language, oldest → newest
  weekly_summary_hi: string,
  weekly_summary_en: string,
  streak_days: int,             // consecutive calendar days (server local date) ending today or yesterday with ≥1 attempt in ANY language
  best_cwpm: int                // best in that language; 0 if none
}
AttemptSummary { attempt_id: int, started_at: string (ISO-8601 UTC), language: "hi"|"en", cwpm: int, accuracy: float, band: "red"|"yellow"|"green" }
404 → Error (code "child_not_found")
```

## Errors
Every non-2xx response (including FastAPI validation errors → 422 code "invalid_request",
unknown routes → 404 "not_found", wrong method → 405 "method_not_allowed",
unhandled errors → 500 "internal_error"):
```
{ "error": { "code": string, "message_hi": string, "message_en": string } }
```

---

## Internal module contract (backend, Agent 1 ⇄ Agent 2)

`backend/app/` is a package named `app`. Run from `backend/`: `uvicorn app.main:app`.

### `app.scoring`
```python
def normalise_word(s: str) -> str
def tokenise(text: str) -> list[str]
def score(expected_text: str, recognised: list[dict], grade: int = 2,
          duration_override_sec: float | None = None, language: str = "hi") -> dict
    # recognised items: {"word","start","end","prob"}; returns dict with keys
    # word_results, insertions, correct, total, cwpm, accuracy, duration_sec,
    # long_pauses, difficult_words, band   (exactly as scoring-fixtures.json)
BANDS: dict[str, dict[int, tuple[int, int]]]     # per language, per grade
```

### `app.models`  — SQLModel tables `Child`, `Passage`, `Attempt`, `WordStat` (see build prompt).
v2: `Child.reading_language`, `Passage.language`, `Attempt.language` (str, default "hi").
`WordStat` key becomes (child_id, language, word).
JSON columns (`word_results`, `long_pauses`) stored as JSON (sa `JSON` type).
All datetimes are naive UTC (`datetime.utcnow()` equivalent via `datetime.now(timezone.utc).replace(tzinfo=None)`).

### `app.db`
```python
engine                                  # from settings DATABASE_URL (default sqlite:///./data/padho.db); creates ./data dir for sqlite
def init_db(engine=None) -> None        # create tables, add missing v2 columns to an existing v1 DB
                                        # (child.reading_language, passage.language, attempt.language,
                                        #  wordstat.language — default "hi"), then seed each language
                                        # whose seed passages are missing
def get_session() -> Iterator[Session]  # FastAPI dependency
def create_child(session, name: str, grade: int, avatar: str) -> Child
def get_child(session, child_id: int) -> Child | None
def list_children(session) -> list[Child]
def delete_child_cascade(session, child_id: int) -> bool
def get_passage(session, passage_id: int) -> Passage | None
def list_passages(session, grade: int, source: str | None = None, language: str = "hi") -> list[Passage]
def create_passage(session, grade: int, text: str, source: str = "generated", language: str = "hi") -> Passage
def save_attempt(session, child_id: int, passage_id: int, score: dict, transcript: str,
                 feedback_text: str, feedback_source: str, started_at: datetime | None = None) -> Attempt
    # also upserts WordStat for every non-correct word (by display word) and long-pause words
def recent_attempts(session, child_id: int, n: int = 7, language: str | None = None) -> list[Attempt]   # oldest → newest; None = all languages
def last_attempt(session, child_id: int, language: str | None = None) -> Attempt | None
def weekly_stats(session, child_id: int, now: datetime | None = None, language: str | None = None) -> dict
    # {"count", "avg_cwpm", "best_cwpm", "first_cwpm", "last_cwpm", "days_practised"} over last 7 days; ints, 0 when empty
def streak_days(session, child_id: int, today: date | None = None) -> int
def best_cwpm(session, child_id: int, language: str | None = None) -> int
def top_difficult_words(session, child_id: int, n: int = 5, language: str | None = None) -> list[str]
    # ordered by (wrong_count + check_count + skipped_count) desc, then last_seen desc
def last_passage_id(session, child_id: int, language: str | None = None) -> int | None
```
`app.config.settings` (Agent 2) exposes `DATABASE_URL`; `app.db` reads it via
`from app.config import settings` (fallback to env var / default if import fails).


---

# v3 additions

## Changed shapes
- `Health` → `{ status: "ok"|"degraded", whisper: "ready"|"loading"|"error", live: "ready"|"loading"|"error"|"disabled",
  llm: "available"|"unavailable", db: "ok"|"error", whisper_model, live_model, asr_mock: bool, version, uptime_sec: int }`.
  `status` is "ok" iff whisper == "ready" and db == "ok". Still always 200.
- `Passage` gains `level: 1..5`, and `source` may be `"imported"` (created by an offline sync whose text matched no passage).
- `AssessResult` gains (always sent by the server): `child_id, passage_id, started_at, level (child's level when reading),
  level_change: LevelChange | null, client_attempt_id: string | null, source: "upload"|"live"|"imported"`.
  `LevelChange { from, to, direction: "up"|"down", message_hi, message_en }`, non-null only on the attempt that changed the level.
- `POST /api/assess` takes the optional extra form fields `live_session_id` (string, informational) and `client_attempt_id` (string ≤ 64).
  **Idempotent**: if an attempt with that `client_attempt_id` already exists, it returns that attempt (200) without transcribing again.
- `DELETE /api/children/{id}` also deletes `PracticeStat` and `ChildLevel` rows.

## New endpoints
```
GET  /api/children/{id}                 → Child                                  404 child_not_found
GET  /api/passages/{id}                 → Passage                                404 passage_not_found
GET  /api/attempts/{id}                 → AttemptDetail (AssessResult + child_id, passage_id, started_at, passage_text, grade)
                                                                                 404 attempt_not_found
POST /api/attempts/import  (JSON AttemptImport)  → AssessResult (source "imported")
     Offline sync. The SERVER re-scores `recognised` with app.scoring (deterministic) using duration_override_sec = duration_sec.
     Passage: `passage_id` if it exists AND its text == passage_text; else an existing passage with the same text + language;
     else a new Passage(source="imported", grade, language, level = child's level). Idempotent on client_attempt_id (200, existing attempt).
     404 child_not_found.
WS   /api/ws/read?child_id=&passage_id=  → contracts/ws-protocol.md
GET  /api/children/{id}/practice?language=     → PracticeList { language, words: [{ word, reason: wrong|check|skipped|pause, times }] }
POST /api/practice (multipart: audio, child_id, word, language?)  → PracticeResult
     { word, heard, correct, feedback_text_hi, feedback_text_en, attempts, correct_streak, mastered }
     400 audio_* errors as /assess; 404 child_not_found; 503 asr_loading/asr_error
GET  /api/children/{id}/level?language=        → LevelInfo { language, grade, level, max_level: 5, progress_to_next, rule_hi, rule_en }
GET  /api/children/{id}/dashboard?language=    → DashboardData (contracts/types.ts)
GET  /api/dashboard/overview                   → Overview { children: OverviewChild[] }
```
`language` always defaults to the child's `reading_language`.
New error codes: `attempt_not_found` (404), `word_invalid` (422, empty or too-long practice word).

## Learning-loop rules (Agent 3 implements, everyone relies on them)
- **Practice words**: from the child's attempts in the last 14 days (that language): count per display word of wrong + check + skipped
  statuses, plus long-pause `before_word`s. Return up to 5 with the highest count (ties: most recent first), excluding
  mastered words. `reason` = the category with the most occurrences (ties: wrong > skipped > check > pause).
- **Practice check**: transcribe (main model, vad on, `expected_text=word` used ONLY by the mock), normalise with
  `scoring.normalise_word`, correct = any recognised token equals the target, or (target ≥ 5 chars and char edit distance ≤ 1).
  Update `PracticeStat` (attempts, correct_count, correct_streak (reset on a wrong attempt), mastered_at when the streak hits 3; a mastered word stays mastered).
  Feedback (template; LLM optional and validated): correct → "शाबाश! '{word}' बिल्कुल सही।" ; wrong → "लगभग! फिर से सुनो और बोलो।".
  English: "Well done! '{word}' is exactly right." / "Almost! Listen again and say it."
- **Levels**: 5 per grade, start at 1, stored per (child, language) in `ChildLevel`. **Up**: the last 3 attempts at the current level
  are all green band AND each has accuracy ≥ 0.90 → level + 1 (max 5); the streak then restarts. **Down**: 3 consecutive red attempts
  → level − 1 (min 1); never announced negatively (message_hi "आज आसान कहानी पढ़ेंगे।"). `progress_to_next` = qualifying
  streak / 3 (1.0 at level 5). Only attempts read AT the current level count, so streaks restart after a change. rule_hi: "लगातार 3 कहानियाँ हरे रंग में और 90% सही पढ़ने पर अगला लेवल।"
- **Passage selection**: passages at the child's grade and level (if none, the nearest level); prefer ones containing current practice
  words; LLM generation (if available, ≥ 1 practice word) at the level's length with up to 3 practice words (validated); else
  rotate, **never repeating the last 2 passages** read in that language (if the pool allows).
- **Seed bank**: ≥ 3 original Hindi passages per (grade, level) = 45. Length grows with level within the grade
  (see `app.passages.LEVEL_WORDS`). Higher levels use more conjuncts (संयुक्त अक्षर). The existing English seeds are kept and
  assigned levels; English falls back to the nearest level.

## Reading-health score (Agent 4 implements; deterministic, documented in code + README)
`score = 40·min(1, latest_cwpm / grade_target_low) + 25·accuracy_7d + 20·trend + 15·(days_active_last_7 / 7)`, rounded,
where trend = 1 (improving: avg cwpm of the last 7 days > the previous 7 days by ≥ 2), 0.5 (steady or not enough data), 0 (declining by ≥ 2).
`≥ 70 strong`, `40–69 growing`, `< 40 needs_support`. Wording is always kind ("थोड़ी और मदद चाहिए", never "fail").
Benchmark: grade_target_low/high come from `app.scoring.BANDS` (green_from) plus constants in `app/dashboard.py`
with these exact values (Hindi NIPUN-aligned): hi {1: (25, 45), 2: (45, 60), 3: (60, 75)},
en {1: (20, 40), 2: (30, 60), 3: (40, 80)}. label_hi e.g. "कक्षा 2 का लक्ष्य: 45–60 शब्द प्रति मिनट".

## ASR mock (`ASR_MOCK=1`, for CI / E2E; LEAD implements in `app/asr.py`)
- `asr.status()` is "ready" immediately; no model is loaded.
- `asr.mock_words(expected_text, duration_sec, mode)`:
  - `mode="final"`: every expected token, 0.4 s apart starting at 0.3 s; tokens at index % 6 == 4 replaced by a wrong word
    ("कमल" for hi, "apple" for en) — so results are yellow/green with some red words.
  - `mode="live"`: the first `ceil(duration_sec × 2.5)` tokens of the same sequence.
  - `mode="word"`: the expected text exactly (practice is always correct in the mock).
- `asr.transcribe(wav_path, language, expected_text=None, mode="final")` uses the mock when ASR_MOCK is on.
  **expected_text is NEVER passed to real Whisper.**

## Internal module contract v3 (backend)
```python
# app.attempt_service (LEAD) — the ONE place an attempt is finalised (upload, WebSocket, import)
def finalize_attempt(session, child, passage, words: list[dict], *, duration_override_sec: float | None = None,
                     client_attempt_id: str | None = None, source: str = "upload",
                     started_at: datetime | None = None) -> dict          # AssessResult JSON dict
def find_by_client_id(session, client_attempt_id: str | None) -> Attempt | None
def attempt_result(session, attempt) -> dict                             # AssessResult dict for a stored Attempt
def attempt_detail(session, attempt) -> dict                             # AttemptDetail dict
# blocking (DB + optional LLM): call via asyncio.to_thread from async code, with its own Session(db.engine)

# app.levels (Agent 3)
MAX_LEVEL = 5
def get_level(session, child_id: int, language: str) -> int
def level_info(session, child, language: str) -> dict                   # LevelInfo
def apply_attempt(session, child, attempt) -> dict | None                # LevelChange or None; called by finalize_attempt AFTER save

# app.practice (Agent 3)
def practice_words(session, child_id: int, language: str, now: datetime | None = None) -> list[dict]
def check_word(session, child, word: str, recognised: list[dict], language: str) -> dict   # PracticeResult

# app.dashboard (Agent 4)
def build_dashboard(session, child, language: str, now: datetime | None = None) -> dict    # DashboardData
def build_overview(session, now: datetime | None = None) -> dict                           # Overview

# app.live (Agent 2) — ReadingSession, SessionManager; app.routes.ws (Agent 2)
```
New tables (LEAD, in `app.models`): `ChildLevel(child_id, language, level, updated_at)` and
`PracticeStat(child_id, language, word, attempts, correct_count, correct_streak, last_heard, last_practiced, mastered_at)`.
`Attempt` gains `client_attempt_id (unique), level, source, feedback_text_en, change_vs_last, level_change (JSON), difficult_words (JSON)`;
`Passage` gains `level`. `init_db` adds the missing columns to an existing database.

---

# v4 additions: parent accounts

All child-scoped endpoints (`/children*`, `/passages*`, `/assess`, `/attempts*`, `/practice`, `/dashboard*`) require
`Authorization: Bearer <token>`; without it → 401 `auth_required`. A child belongs to the parent who created it; another
parent's child, attempt or dashboard answers 404 (`child_not_found` / `attempt_not_found`) — never revealed.
`/api/health` and `/api/auth/*` are public. `AUTH_REQUIRED=false` restores the open v3 behaviour (tests / kiosks).

```
POST /api/auth/register {name (1–60), login (email or 10–13 digit phone), password (≥ 8)}
     201 → {token, user: User, claimed_children: int}   409 login_taken · 422 login_invalid
     The FIRST parent to register also receives every child created before accounts existed (claimed_children).
POST /api/auth/login    {login, password} → {token, user}       401 login_failed · 429 login_throttled (10 fails / 10 min)
POST /api/auth/logout   → {ok: true}   (ends this token's session)
GET  /api/auth/me       → User          401 auth_required
User { id, name, login, created_at }
```
Passwords: stdlib scrypt (n=2^14, r=8, p=1, per-user salt). Tokens: 32 random bytes; only their SHA-256 is stored;
sessions last `SESSION_DAYS` (60). WebSocket `/api/ws/read`: the token goes in the `start` message
(`{"type":"start", …, "token": "<token>"}`) because browsers can't set WebSocket headers; error `auth_required` (close 1008).
