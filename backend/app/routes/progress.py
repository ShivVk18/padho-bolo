from __future__ import annotations

from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query
from sqlmodel import Session

from app import db, feedback
from app.routes.common import iso_z, require_child
from app.schemas import Progress

router = APIRouter(tags=["progress"])


@router.get("/children/{child_id}/progress", response_model=Progress)
def progress(
    child_id: int,
    language: Optional[Literal["hi", "en"]] = Query(None, description="Defaults to the child's reading_language"),
    session: Session = Depends(db.get_session),
) -> dict:
    child = require_child(session, child_id)
    lang = language or child.reading_language or "hi"
    attempts = db.recent_attempts(session, child.id, n=7, language=lang)
    streak = db.streak_days(session, child.id)  # practice streak counts any language
    week = db.weekly_stats(session, child.id, language=lang)
    words = db.top_difficult_words(session, child.id, n=5, language=lang)
    summary_hi, _source = feedback.weekly_summary_hi(child.name, week, streak, words, lang)
    return {
        "language": lang,
        "attempts": [
            {"attempt_id": a.id, "started_at": iso_z(a.started_at), "language": a.language or "hi",
             "cwpm": a.cwpm, "accuracy": a.accuracy, "band": a.band}
            for a in attempts
        ],
        "weekly_summary_hi": summary_hi,
        "weekly_summary_en": feedback.weekly_summary_en(child.name, week, streak, words, lang),
        "streak_days": streak,
        "best_cwpm": db.best_cwpm(session, child.id, lang),
    }
