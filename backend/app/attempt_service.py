"""The ONE place an attempt is finalised (LEAD, contracts/api.md "Internal module contract v3").

Used by POST /api/assess (upload), WS /api/ws/read (live, final pass) and
POST /api/attempts/import (offline sync). Scores come only from app.scoring.

Blocking (DB + optional LLM feedback): from async code call via asyncio.to_thread
with a Session that is used by that thread only.
"""
from __future__ import annotations

import logging
from datetime import datetime
from typing import Any, Optional

from sqlmodel import Session, select

from app import db, feedback, levels, scoring
from app.models import Attempt, Child, Passage
from app.routes.common import iso_z

log = logging.getLogger("padho.attempts")


def find_by_client_id(session: Session, client_attempt_id: Optional[str],
                      child_id: Optional[int] = None) -> Optional[Attempt]:
    """The attempt with this idempotency key — scoped to ``child_id`` when given (v4: never another
    parent's attempt)."""
    if not client_attempt_id:
        return None
    stmt = select(Attempt).where(Attempt.client_attempt_id == client_attempt_id)
    if child_id is not None:
        stmt = stmt.where(Attempt.child_id == child_id)
    return session.exec(stmt).first()


def _clean_word_results(word_results: list[dict]) -> list[dict]:
    # `heard` is omitted (not null) for skipped words.
    return [{k: v for k, v in wr.items() if not (k == "heard" and v is None)} for wr in word_results]


def attempt_result(session: Session, attempt: Attempt) -> dict[str, Any]:
    """AssessResult JSON dict for a stored attempt."""
    return {
        "attempt_id": attempt.id,
        "language": attempt.language or "hi",
        "transcript": attempt.transcript,
        "word_results": _clean_word_results(list(attempt.word_results or [])),
        "insertions": attempt.insertions,
        "correct": attempt.correct,
        "total": attempt.total,
        "cwpm": attempt.cwpm,
        "accuracy": attempt.accuracy,
        "duration_sec": attempt.duration_sec,
        "long_pauses": list(attempt.long_pauses or []),
        "difficult_words": list(attempt.difficult_words or []),
        "band": attempt.band,
        "change_vs_last": attempt.change_vs_last,
        "feedback_text_hi": attempt.feedback_text,
        "feedback_text_en": attempt.feedback_text_en,
        "feedback_source": attempt.feedback_source if attempt.feedback_source in ("llm", "template") else "template",
        "child_id": attempt.child_id,
        "passage_id": attempt.passage_id,
        "started_at": iso_z(attempt.started_at),
        "level": int(attempt.level or 1),
        "level_change": attempt.level_change,
        "client_attempt_id": attempt.client_attempt_id,
        "source": attempt.source or "upload",
    }


def attempt_detail(session: Session, attempt: Attempt) -> dict[str, Any]:
    """AttemptDetail JSON dict (AssessResult + passage_text + grade)."""
    out = attempt_result(session, attempt)
    passage = session.get(Passage, attempt.passage_id)
    child = session.get(Child, attempt.child_id)
    out["passage_text"] = passage.text if passage is not None else ""
    out["grade"] = int(child.grade) if child is not None else int(passage.grade if passage else 2)
    return out


def finalize_attempt(
    session: Session,
    child: Child,
    passage: Passage,
    words: list[dict],
    *,
    duration_override_sec: Optional[float] = None,
    client_attempt_id: Optional[str] = None,
    source: str = "upload",
    started_at: Optional[datetime] = None,
) -> dict[str, Any]:
    """Score → save → level → feedback. Returns the AssessResult dict.

    Idempotent on ``client_attempt_id``: an existing attempt is returned unchanged.
    """
    existing = find_by_client_id(session, client_attempt_id, child.id)
    if existing is not None:
        return attempt_result(session, existing)

    language = passage.language or "hi"
    transcript = " ".join(w["word"] for w in words)
    result = scoring.score(passage.text, words, grade=int(child.grade),
                           duration_override_sec=duration_override_sec, language=language)

    # change_vs_last: vs the previous attempt in the SAME language, computed BEFORE saving this one.
    previous = db.last_attempt(session, child.id, language)
    change_vs_last = int(result["cwpm"]) - int(previous.cwpm) if previous is not None else None
    level_now = levels.get_level(session, child.id, language)

    attempt = db.save_attempt(session, child.id, passage.id, result, transcript,
                              feedback_text="", feedback_source="template",
                              started_at=started_at, language=language)
    attempt.client_attempt_id = client_attempt_id or None
    attempt.source = source
    attempt.level = level_now
    attempt.change_vs_last = change_vs_last
    attempt.difficult_words = list(result["difficult_words"])
    session.add(attempt)
    session.commit()
    session.refresh(attempt)

    try:
        change = levels.apply_attempt(session, child, attempt)
    except Exception:  # noqa: BLE001 — levelling must never lose a reading
        log.exception("levels.apply_attempt failed")
        change = None

    # Feedback after saving so the streak includes today's reading.
    streak = db.streak_days(session, child.id)
    fb_args = (child.name, int(result["cwpm"]), change_vs_last, list(result["difficult_words"]),
               str(result["band"]), streak, int(result["correct"]), language)
    text_hi, fb_source = feedback.attempt_feedback_hi(*fb_args)
    text_en = feedback.template_feedback_en(*fb_args)

    attempt.feedback_text, attempt.feedback_source, attempt.feedback_text_en = text_hi, fb_source, text_en
    attempt.level_change = change
    session.add(attempt)
    session.commit()
    session.refresh(attempt)
    return attempt_result(session, attempt)
