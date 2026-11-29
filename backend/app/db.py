"""Database engine, session dependency and data-access helpers (Agent 1).

Every helper takes an explicit ``Session`` so tests can use an in-memory engine.
All stored datetimes are naive UTC; "calendar day" logic uses the server's
local date (per contracts/api.md).
"""
from __future__ import annotations

import math
import os
from collections.abc import Iterator
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Optional

from sqlalchemy import func, inspect, text
from sqlalchemy.engine import Engine, make_url
from sqlmodel import Session, SQLModel, col, create_engine, delete, select

from app.models import Attempt, Child, ChildLevel, Passage, PracticeStat, WordStat, utcnow

__all__ = [
    "engine",
    "make_engine",
    "init_db",
    "get_session",
    "create_child",
    "update_child",
    "get_child",
    "list_children",
    "delete_child_cascade",
    "get_passage",
    "list_passages",
    "create_passage",
    "save_attempt",
    "recent_attempts",
    "last_attempt",
    "weekly_stats",
    "streak_days",
    "best_cwpm",
    "top_difficult_words",
    "last_passage_id",
]

DEFAULT_DATABASE_URL = "sqlite:///./data/padho.db"


def _database_url() -> str:
    try:
        from app.config import settings  # Agent 2

        return str(settings.DATABASE_URL)
    except (ImportError, AttributeError):
        return os.environ.get("DATABASE_URL", DEFAULT_DATABASE_URL)


def make_engine(url: str) -> Engine:
    """Create an engine; for sqlite file URLs, ensure the parent dir exists."""
    kwargs: dict[str, Any] = {}
    parsed = make_url(url)
    if parsed.get_backend_name() == "sqlite":
        kwargs["connect_args"] = {"check_same_thread": False}
        db_path = parsed.database
        if db_path and db_path != ":memory:" and not db_path.startswith("file:"):
            Path(db_path).expanduser().parent.mkdir(parents=True, exist_ok=True)
    return create_engine(url, **kwargs)


engine: Engine = make_engine(_database_url())


# v2 columns added to v1 tables (all default to Hindi, the only v1 language).
_V2_COLUMNS: dict[str, str] = {"child": "reading_language", "passage": "language", "attempt": "language"}

# v3 columns: (table, column, DDL type + default). JSON columns are TEXT-affinity on SQLite.
_V3_COLUMNS: list[tuple[str, str, str]] = [
    ("passage", "level", "INTEGER NOT NULL DEFAULT 1"),
    ("attempt", "feedback_text_en", "VARCHAR NOT NULL DEFAULT ''"),
    ("attempt", "client_attempt_id", "VARCHAR"),
    ("attempt", "source", "VARCHAR NOT NULL DEFAULT 'upload'"),
    ("attempt", "level", "INTEGER NOT NULL DEFAULT 1"),
    ("attempt", "change_vs_last", "INTEGER"),
    ("attempt", "difficult_words", "JSON NOT NULL DEFAULT '[]'"),
    ("attempt", "level_change", "JSON"),
    ("child", "user_id", "INTEGER"),  # v4 accounts
]


def _migrate_v2_to_v3(eng: Engine) -> None:
    """Add v3 columns to an existing database (no-op on a fresh one; create_all makes new tables)."""
    insp = inspect(eng)
    tables = set(insp.get_table_names())
    with eng.begin() as conn:
        for table, column, ddl in _V3_COLUMNS:
            if table in tables and column not in {c["name"] for c in insp.get_columns(table)}:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}"))


def _migrate_v1_to_v2(eng: Engine) -> bool:
    """Upgrade a v1 database in place. Returns True if the wordstat table needs a row copy.

    - child.reading_language / passage.language / attempt.language: ALTER TABLE ADD COLUMN ... DEFAULT 'hi'
    - wordstat: its primary key gains ``language``, which SQLite cannot ALTER, so the old table is
      renamed to ``wordstat_v1`` here and its rows are copied into the new table after create_all.
    Works on SQLite and PostgreSQL. A no-op on a fresh or already-migrated database.
    """
    insp = inspect(eng)
    tables = set(insp.get_table_names())
    needs_copy = False
    with eng.begin() as conn:
        for table, column in _V2_COLUMNS.items():
            if table in tables and column not in {c["name"] for c in insp.get_columns(table)}:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} VARCHAR NOT NULL DEFAULT 'hi'"))
        if "wordstat" in tables and "language" not in {c["name"] for c in insp.get_columns("wordstat")}:
            if "wordstat_v1" in tables:  # interrupted earlier migration
                conn.execute(text("DROP TABLE wordstat"))
            else:
                conn.execute(text("ALTER TABLE wordstat RENAME TO wordstat_v1"))
            needs_copy = True
        elif "wordstat_v1" in tables:
            needs_copy = True
    return needs_copy


def _copy_wordstat_v1(eng: Engine) -> None:
    with eng.begin() as conn:
        conn.execute(
            text(
                "INSERT INTO wordstat (child_id, language, word, wrong_count, check_count, skipped_count, last_seen) "
                "SELECT child_id, 'hi', word, wrong_count, check_count, skipped_count, last_seen FROM wordstat_v1"
            )
        )
        conn.execute(text("DROP TABLE wordstat_v1"))


def init_db(engine: Optional[Engine] = None) -> None:
    """Create tables, migrate a v1 database in place, and seed any language missing seed passages."""
    from app.seed.passages import seed_passages

    eng = engine if engine is not None else globals()["engine"]
    needs_copy = _migrate_v1_to_v2(eng)
    _migrate_v2_to_v3(eng)
    SQLModel.metadata.create_all(eng)
    if needs_copy:
        _copy_wordstat_v1(eng)
    with Session(eng) as session:
        seed_passages(session)


def get_session() -> Iterator[Session]:
    """FastAPI dependency yielding a session bound to the module engine."""
    with Session(engine) as session:
        yield session


# ---- helpers -----------------------------------------------------------------


def _local_date(dt: datetime) -> date:
    """Naive-UTC datetime -> server-local calendar date."""
    return dt.replace(tzinfo=timezone.utc).astimezone().date()


def _round_half_up(x: float) -> int:
    return int(math.floor(x + 0.5))


# ---- children ----------------------------------------------------------------


def create_child(session: Session, name: str, grade: int, avatar: str, reading_language: str = "hi") -> Child:
    child = Child(name=name, grade=grade, avatar=avatar, reading_language=reading_language)
    session.add(child)
    session.commit()
    session.refresh(child)
    return child


def update_child(session: Session, child_id: int, **fields: Any) -> Optional[Child]:
    """Update name/grade/avatar/reading_language (None values are ignored). None if not found."""
    child = session.get(Child, child_id)
    if child is None:
        return None
    for key in ("name", "grade", "avatar", "reading_language"):
        value = fields.get(key)
        if value is not None:
            setattr(child, key, value)
    session.add(child)
    session.commit()
    session.refresh(child)
    return child


def get_child(session: Session, child_id: int) -> Optional[Child]:
    return session.get(Child, child_id)


def list_children(session: Session) -> list[Child]:
    return list(session.exec(select(Child).order_by(col(Child.id))).all())


def delete_child_cascade(session: Session, child_id: int) -> bool:
    """Delete a child with all their attempts and word stats. False if not found."""
    child = session.get(Child, child_id)
    if child is None:
        return False
    session.exec(delete(Attempt).where(col(Attempt.child_id) == child_id))  # type: ignore[call-overload]
    session.exec(delete(WordStat).where(col(WordStat.child_id) == child_id))  # type: ignore[call-overload]
    session.exec(delete(PracticeStat).where(col(PracticeStat.child_id) == child_id))  # type: ignore[call-overload]
    session.exec(delete(ChildLevel).where(col(ChildLevel.child_id) == child_id))  # type: ignore[call-overload]
    session.delete(child)
    session.commit()
    return True


# ---- passages ----------------------------------------------------------------


def get_passage(session: Session, passage_id: int) -> Optional[Passage]:
    return session.get(Passage, passage_id)


def list_passages(session: Session, grade: int, source: Optional[str] = None, language: str = "hi") -> list[Passage]:
    stmt = select(Passage).where(Passage.grade == grade, Passage.language == language)
    if source is not None:
        stmt = stmt.where(Passage.source == source)
    return list(session.exec(stmt.order_by(col(Passage.id))).all())


def create_passage(
    session: Session, grade: int, text: str, source: str = "generated", language: str = "hi", level: int = 1
) -> Passage:
    passage = Passage(grade=grade, text=text, source=source, language=language, level=level)
    session.add(passage)
    session.commit()
    session.refresh(passage)
    return passage


# ---- attempts ----------------------------------------------------------------


def save_attempt(
    session: Session,
    child_id: int,
    passage_id: int,
    score: dict[str, Any],
    transcript: str,
    feedback_text: str,
    feedback_source: str,
    started_at: Optional[datetime] = None,
    language: Optional[str] = None,
) -> Attempt:
    """Persist an attempt and upsert WordStat rows for problem words.

    wrong → wrong_count, check → check_count, skipped → skipped_count (one per
    occurrence). A long-pause ``before_word`` adds check_count only if that word
    was not already counted for this attempt.
    """
    when = started_at if started_at is not None else utcnow()
    if when.tzinfo is not None:
        when = when.astimezone(timezone.utc).replace(tzinfo=None)

    if language is None:
        passage = session.get(Passage, passage_id)
        language = passage.language if passage is not None else "hi"

    word_results = list(score.get("word_results", []))
    long_pauses = list(score.get("long_pauses", []))
    attempt = Attempt(
        child_id=child_id,
        passage_id=passage_id,
        started_at=when,
        language=language,
        duration_sec=float(score.get("duration_sec", 0.0)),
        transcript=transcript,
        word_results=word_results,
        insertions=int(score.get("insertions", 0)),
        correct=int(score.get("correct", 0)),
        total=int(score.get("total", 0)),
        cwpm=int(score.get("cwpm", 0)),
        accuracy=float(score.get("accuracy", 0.0)),
        long_pauses=long_pauses,
        band=str(score.get("band", "red")),
        feedback_text=feedback_text,
        feedback_source=feedback_source,
    )
    session.add(attempt)

    # word -> [wrong, check, skipped]
    deltas: dict[str, list[int]] = {}
    field_for = {"wrong": 0, "check": 1, "skipped": 2}
    for wr in word_results:
        idx = field_for.get(wr.get("status", ""))
        if idx is not None:
            deltas.setdefault(wr["word"], [0, 0, 0])[idx] += 1
    for lp in long_pauses:
        w = lp.get("before_word")
        if w and w not in deltas:
            deltas[w] = [0, 1, 0]

    for word, (wrong, check, skipped) in deltas.items():
        stat = session.get(WordStat, (child_id, language, word))
        if stat is None:
            stat = WordStat(child_id=child_id, language=language, word=word, last_seen=when)
        stat.wrong_count += wrong
        stat.check_count += check
        stat.skipped_count += skipped
        if stat.last_seen is None or when > stat.last_seen:
            stat.last_seen = when
        session.add(stat)

    session.commit()
    session.refresh(attempt)
    return attempt


def _lang(stmt: Any, language: Optional[str]) -> Any:
    return stmt.where(Attempt.language == language) if language is not None else stmt


def recent_attempts(session: Session, child_id: int, n: int = 7, language: Optional[str] = None) -> list[Attempt]:
    """Last ``n`` attempts (optionally in one language), oldest → newest."""
    stmt = (
        _lang(select(Attempt).where(Attempt.child_id == child_id), language)
        .order_by(col(Attempt.started_at).desc(), col(Attempt.id).desc())
        .limit(n)
    )
    return list(reversed(session.exec(stmt).all()))


def last_attempt(session: Session, child_id: int, language: Optional[str] = None) -> Optional[Attempt]:
    stmt = (
        _lang(select(Attempt).where(Attempt.child_id == child_id), language)
        .order_by(col(Attempt.started_at).desc(), col(Attempt.id).desc())
        .limit(1)
    )
    return session.exec(stmt).first()


def weekly_stats(
    session: Session, child_id: int, now: Optional[datetime] = None, language: Optional[str] = None
) -> dict[str, int]:
    """Stats over attempts in the last 7 days (now − 7d, now]. Ints; 0 when empty."""
    end = now if now is not None else utcnow()
    if end.tzinfo is not None:
        end = end.astimezone(timezone.utc).replace(tzinfo=None)
    start = end - timedelta(days=7)
    stmt = _lang(
        select(Attempt).where(Attempt.child_id == child_id, Attempt.started_at > start, Attempt.started_at <= end),
        language,
    ).order_by(col(Attempt.started_at), col(Attempt.id))
    rows = list(session.exec(stmt).all())
    if not rows:
        return {"count": 0, "avg_cwpm": 0, "best_cwpm": 0, "first_cwpm": 0, "last_cwpm": 0, "days_practised": 0}
    cw = [a.cwpm for a in rows]
    return {
        "count": len(rows),
        "avg_cwpm": _round_half_up(sum(cw) / len(cw)),
        "best_cwpm": max(cw),
        "first_cwpm": cw[0],
        "last_cwpm": cw[-1],
        "days_practised": len({_local_date(a.started_at) for a in rows}),
    }


def streak_days(session: Session, child_id: int, today: Optional[date] = None) -> int:
    """Consecutive local calendar days with ≥1 attempt, ending today or yesterday."""
    day = today if today is not None else date.today()
    stmt = select(Attempt.started_at).where(Attempt.child_id == child_id)
    days = {_local_date(dt) for dt in session.exec(stmt).all()}
    if day not in days:
        day = day - timedelta(days=1)
        if day not in days:
            return 0
    streak = 0
    while day in days:
        streak += 1
        day -= timedelta(days=1)
    return streak


def best_cwpm(session: Session, child_id: int, language: Optional[str] = None) -> int:
    stmt = _lang(select(func.max(Attempt.cwpm)).where(Attempt.child_id == child_id), language)
    value = session.exec(stmt).first()
    return int(value) if value is not None else 0


def top_difficult_words(session: Session, child_id: int, n: int = 5, language: Optional[str] = None) -> list[str]:
    """Words ordered by (wrong + check + skipped) desc, then last_seen desc."""
    total = col(WordStat.wrong_count) + col(WordStat.check_count) + col(WordStat.skipped_count)
    base = select(WordStat.word).where(WordStat.child_id == child_id, total > 0)
    if language is not None:
        base = base.where(WordStat.language == language)
    stmt = (
        base
        .order_by(total.desc(), col(WordStat.last_seen).desc(), col(WordStat.word))
        .limit(n)
    )
    return list(session.exec(stmt).all())


def last_passage_id(session: Session, child_id: int, language: Optional[str] = None) -> Optional[int]:
    attempt = last_attempt(session, child_id, language)
    return attempt.passage_id if attempt is not None else None
