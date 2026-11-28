"""Padho Bolo API contract v1 — mirrors contracts/api.md. Owned by LEAD.

The backend imports these via `app.schemas` (a copy kept in sync by the LEAD;
see backend/app/schemas.py). Do not edit without updating api.md and types.ts.
"""
from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field

Grade = Literal[1, 2, 3]
Band = Literal["red", "yellow", "green"]
WordStatus = Literal["correct", "wrong", "skipped", "check"]


class Health(BaseModel):
    whisper: Literal["ready", "loading", "error"]
    llm: Literal["available", "unavailable"]
    version: str


class ChildCreate(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    grade: Grade
    avatar: str = Field(min_length=1, max_length=32)


class ChildOut(ChildCreate):
    id: int
    created_at: str


class PassageOut(BaseModel):
    id: int
    grade: Grade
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
    feedback_source: Literal["llm", "template"]


class AttemptSummary(BaseModel):
    attempt_id: int
    started_at: str
    cwpm: int
    accuracy: float
    band: Band


class Progress(BaseModel):
    attempts: list[AttemptSummary]
    weekly_summary_hi: str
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
