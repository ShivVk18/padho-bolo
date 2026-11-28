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


class Child(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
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
    source: str = "seed"  # "seed" | "generated"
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


class WordStat(SQLModel, table=True):
    child_id: int = Field(foreign_key="child.id", primary_key=True)
    language: str = Field(default="hi", primary_key=True)
    word: str = Field(primary_key=True)
    wrong_count: int = 0
    check_count: int = 0
    skipped_count: int = 0
    last_seen: datetime = Field(default_factory=utcnow, sa_type=DateTime)
