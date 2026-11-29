"""SQLModel tables. All datetimes are naive UTC.

v2: reading languages ("hi" | "en"). Existing v1 databases are migrated in place by app.db.init_db.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy import JSON, Column, DateTime
from sqlmodel import Field, SQLModel


# Naive-UTC storage: sa_type=DateTime (timezone=False) on every datetime field.


def utcnow() -> datetime:
    """Naive UTC 'now' (replacement for the deprecated datetime.utcnow())."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(SQLModel, table=True):
    """v4: a parent account. Passwords are scrypt-hashed (stdlib); no external auth service."""
    id: Optional[int] = Field(default=None, primary_key=True)
    name: str
    login: str = Field(index=True, unique=True)  # lowercased email or 10-digit phone
    password_hash: str
    created_at: datetime = Field(default_factory=utcnow, sa_type=DateTime)


class AuthSession(SQLModel, table=True):
    """v4: login session. Only a SHA-256 of the bearer token is stored."""
    token_hash: str = Field(primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    created_at: datetime = Field(default_factory=utcnow, sa_type=DateTime)
    expires_at: datetime = Field(sa_type=DateTime)


class Child(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: Optional[int] = Field(default=None, foreign_key="user.id", index=True)  # v4 owner (None = legacy)
    name: str
    grade: int
    avatar: str
    reading_language: str = Field(default="hi")  # language the child is learning to read: "hi" | "en"
    created_at: datetime = Field(default_factory=utcnow, sa_type=DateTime)


class Passage(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    grade: int = Field(index=True)
    language: str = Field(default="hi", index=True)  # "hi" | "en"
    text: str
    source: str = "seed"  # "seed" | "generated" | "imported"
    level: int = Field(default=1, index=True)  # v3: difficulty 1..5 within the grade
    created_at: datetime = Field(default_factory=utcnow, sa_type=DateTime)


class Attempt(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    child_id: int = Field(foreign_key="child.id", index=True)
    passage_id: int = Field(foreign_key="passage.id", index=True)
    started_at: datetime = Field(default_factory=utcnow, sa_type=DateTime, index=True)
    language: str = Field(default="hi")  # = the passage's language
    duration_sec: float = 0.0
    transcript: str = ""
    word_results: list[dict[str, Any]] = Field(default_factory=list, sa_column=Column(JSON, nullable=False))
    insertions: int = 0
    correct: int = 0
    total: int = 0
    cwpm: int = 0
    accuracy: float = 0.0
    long_pauses: list[dict[str, Any]] = Field(default_factory=list, sa_column=Column(JSON, nullable=False))
    band: str = "red"
    feedback_text: str = ""
    feedback_source: str = "template"  # "llm" | "template"
    # v3
    feedback_text_en: str = ""
    client_attempt_id: Optional[str] = Field(default=None, index=True)  # idempotency key (upload / WS / offline import)
    source: str = "upload"  # "upload" | "live" | "imported"
    level: int = 1  # child's level (in this language) when reading
    change_vs_last: Optional[int] = None
    difficult_words: list[str] = Field(default_factory=list, sa_column=Column(JSON, nullable=False))
    level_change: Optional[dict[str, Any]] = Field(default=None, sa_column=Column(JSON, nullable=True))


class WordStat(SQLModel, table=True):
    child_id: int = Field(foreign_key="child.id", primary_key=True)
    language: str = Field(default="hi", primary_key=True)
    word: str = Field(primary_key=True)
    wrong_count: int = 0
    check_count: int = 0
    skipped_count: int = 0
    last_seen: datetime = Field(default_factory=utcnow, sa_type=DateTime)


class ChildLevel(SQLModel, table=True):
    """v3: reading level (1..5) per child per reading language."""
    child_id: int = Field(foreign_key="child.id", primary_key=True)
    language: str = Field(default="hi", primary_key=True)
    level: int = 1
    updated_at: datetime = Field(default_factory=utcnow, sa_type=DateTime)


class PracticeStat(SQLModel, table=True):
    """v3: per-word practice progress. Mastered = 3 correct practice attempts in a row."""
    child_id: int = Field(foreign_key="child.id", primary_key=True)
    language: str = Field(default="hi", primary_key=True)
    word: str = Field(primary_key=True)
    attempts: int = 0
    correct_count: int = 0
    correct_streak: int = 0
    last_heard: str = ""
    last_practiced: datetime = Field(default_factory=utcnow, sa_type=DateTime)
    mastered_at: Optional[datetime] = Field(default=None, sa_type=DateTime)
