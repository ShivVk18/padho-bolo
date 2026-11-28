from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlmodel import Session

from app import db, feedback
from app.routes.common import iso_z, require_child
from app.schemas import Progress

router = APIRouter(tags=["progress"])


@router.get("/children/{child_id}/progress", response_model=Progress)
def progress(child_id: int, session: Session = Depends(db.get_session)) -> dict:
    child = require_child(session, child_id)
    attempts = db.recent_attempts(session, child.id, n=7)
    streak = db.streak_days(session, child.id)
    summary, _source = feedback.weekly_summary_hi(
        child.name, db.weekly_stats(session, child.id), streak, db.top_difficult_words(session, child.id, n=5)
    )
    return {
        "attempts": [
            {"attempt_id": a.id, "started_at": iso_z(a.started_at), "cwpm": a.cwpm,
             "accuracy": a.accuracy, "band": a.band}
            for a in attempts
        ],
        "weekly_summary_hi": summary,
        "streak_days": streak,
        "best_cwpm": db.best_cwpm(session, child.id),
    }
