# Padho Bolo — API Contract (v2: Hindi + English)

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
200 → Health { whisper: "ready" | "loading" | "error", llm: "available" | "unavailable", version: string }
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
