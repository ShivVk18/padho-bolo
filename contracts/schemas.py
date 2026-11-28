"""Padho Bolo API contract v2 (Hindi + English) — mirrors contracts/api.md. Owned by LEAD.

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


class Health(BaseModel):
    whisper: Literal["ready", "loading", "error"]
    llm: Literal["available", "unavailable"]
    version: str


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
    source: Literal["seed", "generated"]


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


class DeletedOut(BaseModel):
    deleted: Literal[True] = True


class ErrorBody(BaseModel):
    code: str
    message_hi: str
    message_en: str


class ApiError(BaseModel):
    error: ErrorBody
