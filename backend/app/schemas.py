"""Padho Bolo API contract v3 (live reading, learning loop, dashboard) — mirrors contracts/api.md. Owned by LEAD.

The backend imports these via `app.schemas` (a copy kept in sync by the LEAD;
see backend/app/schemas.py). Do not edit without updating api.md and types.ts.
"""
from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field

Grade = Literal[1, 2, 3]
Band = Literal["red", "yellow", "green"]
WordStatus = Literal["correct", "wrong", "skipped", "check"]
ReadingLanguage = Literal["hi", "en"]
Level = Literal[1, 2, 3, 4, 5]
AsrStatus = Literal["ready", "loading", "error"]
HealthStatus = Literal["strong", "growing", "needs_support"]
Trend = Literal["up", "down", "steady", "none"]


class Health(BaseModel):
    status: Literal["ok", "degraded"]
    whisper: AsrStatus
    live: Literal["ready", "loading", "error", "disabled"]
    llm: Literal["available", "unavailable"]
    db: Literal["ok", "error"]
    whisper_model: str
    live_model: str
    asr_mock: bool
    tts: Literal["sarvam", "piper", "none"] = "none"
    version: str
    uptime_sec: int


class ChildCreate(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    grade: Grade
    avatar: str = Field(min_length=1, max_length=32)
    reading_language: ReadingLanguage = "hi"


class ChildUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=40)
    grade: Optional[Grade] = None
    avatar: Optional[str] = Field(default=None, min_length=1, max_length=32)
    reading_language: Optional[ReadingLanguage] = None


class ChildOut(BaseModel):
    id: int
    name: str
    grade: Grade
    avatar: str
    reading_language: ReadingLanguage
    created_at: str


class PassageOut(BaseModel):
    id: int
    grade: Grade
    language: ReadingLanguage
    text: str
    source: Literal["seed", "generated", "imported"]
    level: Level = 1


class WordResult(BaseModel):
    word: str
    status: WordStatus
    heard: Optional[str] = None  # omitted from JSON when None (use response_model_exclude_none or model_dump(exclude_none=True))


class LongPause(BaseModel):
    before_word: str
    gap_sec: float


class AssessResult(BaseModel):
    attempt_id: int
    language: ReadingLanguage
    transcript: str
    word_results: list[WordResult]
    insertions: int
    correct: int
    total: int
    cwpm: int
    accuracy: float
    duration_sec: float
    long_pauses: list[LongPause]
    difficult_words: list[str]
    band: Band
    change_vs_last: Optional[int]
    feedback_text_hi: str
    feedback_text_en: str
    feedback_source: Literal["llm", "template"]
    # v3
    child_id: int
    passage_id: int
    started_at: str
    level: Level = 1
    level_change: Optional["LevelChange"] = None
    client_attempt_id: Optional[str] = None
    source: Literal["upload", "live", "imported"] = "upload"


class LevelChange(BaseModel):
    from_: Level = Field(alias="from")
    to: Level
    direction: Literal["up", "down"]
    message_hi: str
    message_en: str

    model_config = {"populate_by_name": True}


class AttemptDetail(AssessResult):
    passage_text: str
    grade: Grade


class RecognisedWord(BaseModel):
    word: str
    start: float
    end: float
    prob: Optional[float] = None


class AttemptImport(BaseModel):
    client_attempt_id: str = Field(min_length=1, max_length=64)
    child_id: int
    passage_id: Optional[int] = None
    passage_text: str = Field(min_length=1, max_length=5000)
    language: ReadingLanguage
    grade: Grade
    recognised: list[RecognisedWord] = Field(default_factory=list, max_length=2000)
    duration_sec: float = Field(ge=0, le=600)
    started_at: str


# ---- learning loop ---------------------------------------------------------

class PracticeWord(BaseModel):
    word: str
    reason: Literal["wrong", "check", "skipped", "pause"]
    times: int


class PracticeList(BaseModel):
    language: ReadingLanguage
    words: list[PracticeWord]


class PracticeResult(BaseModel):
    word: str
    heard: str
    correct: bool
    feedback_text_hi: str
    feedback_text_en: str
    attempts: int
    correct_streak: int
    mastered: bool


class LevelInfo(BaseModel):
    language: ReadingLanguage
    grade: Grade
    level: Level
    max_level: Literal[5] = 5
    progress_to_next: float = Field(ge=0, le=1)
    rule_hi: str
    rule_en: str


# ---- dashboard ---------------------------------------------------------------

class DashChild(BaseModel):
    id: int
    name: str
    grade: Grade
    avatar: str
    level: Level
    progress_to_next: float


class ReadingHealth(BaseModel):
    status: HealthStatus
    score: int = Field(ge=0, le=100)
    summary_hi: str
    summary_en: str


class Kpis(BaseModel):
    latest_cwpm: Optional[int]
    avg_cwpm_7d: Optional[int]
    change_vs_prev_7d: Optional[int]
    accuracy_7d: Optional[float]
    streak_days: int
    total_attempts: int
    minutes_read_7d: float
    words_mastered: int


class CwpmPoint(BaseModel):
    date: str
    cwpm: int
    band: Band


class AccuracyPoint(BaseModel):
    date: str
    accuracy: float


class Benchmark(BaseModel):
    grade_target_low: int
    grade_target_high: int
    label_hi: str
    label_en: str


class DifficultWordOut(BaseModel):
    word: str
    times: int
    mastered: bool


class ErrorMix(BaseModel):
    wrong: int
    skipped: int
    check: int
    long_pauses: int


class CalendarDay(BaseModel):
    date: str
    attempts: int


class RecentAttempt(BaseModel):
    attempt_id: int
    date: str
    passage_preview: str
    cwpm: int
    accuracy: float
    band: Band


class DashboardData(BaseModel):
    language: ReadingLanguage
    child: DashChild
    reading_health: ReadingHealth
    kpis: Kpis
    cwpm_trend: list[CwpmPoint]
    accuracy_trend: list[AccuracyPoint]
    benchmark: Benchmark
    difficult_words: list[DifficultWordOut]
    error_mix: ErrorMix
    activity_calendar: list[CalendarDay]
    recent_attempts: list[RecentAttempt]
    next_steps_hi: list[str] = Field(min_length=2, max_length=2)
    next_steps_en: list[str] = Field(min_length=2, max_length=2)


class OverviewChild(BaseModel):
    id: int
    name: str
    grade: Grade
    avatar: str
    reading_language: ReadingLanguage
    level: Level
    last_cwpm: Optional[int]
    trend: Trend
    health_status: Optional[HealthStatus]
    health_score: Optional[int]
    total_attempts: int
    last_active: Optional[str]


class Overview(BaseModel):
    children: list[OverviewChild]


class AttemptSummary(BaseModel):
    attempt_id: int
    started_at: str
    language: ReadingLanguage
    cwpm: int
    accuracy: float
    band: Band


class Progress(BaseModel):
    language: ReadingLanguage
    attempts: list[AttemptSummary]
    weekly_summary_hi: str
    weekly_summary_en: str
    streak_days: int
    best_cwpm: int


AssessResult.model_rebuild()
AttemptDetail.model_rebuild()


class DeletedOut(BaseModel):
    deleted: Literal[True] = True


class ErrorBody(BaseModel):
    code: str
    message_hi: str
    message_en: str


class ApiError(BaseModel):
    error: ErrorBody
