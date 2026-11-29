"""GET /api/attempts/{id} and POST /api/attempts/import (LEAD)."""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlmodel import Session, select

from app import attempt_service, db, levels
from app.models import Attempt, Passage
from app.routes.common import require_child
from app.routes.errors import ApiError
from app.schemas import AssessResult, AttemptDetail, AttemptImport

router = APIRouter(tags=["attempts"])


@router.get("/attempts/{attempt_id}", response_model=AttemptDetail, response_model_exclude_none=False)
def get_attempt(attempt_id: int, session: Session = Depends(db.get_session)) -> dict:
    attempt = session.get(Attempt, attempt_id)
    if attempt is None:
        raise ApiError("attempt_not_found")
    try:
        require_child(session, attempt.child_id)  # v4: only the owning parent may see it
    except ApiError as e:
        raise ApiError("attempt_not_found") from e
    return attempt_service.attempt_detail(session, attempt)


def _parse_started(s: str) -> datetime | None:
    try:
        dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
    except ValueError:
        return None
    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


@router.post("/attempts/import", response_model=AssessResult)
def import_attempt(body: AttemptImport, session: Session = Depends(db.get_session)) -> dict:
    """Offline sync: the server RE-SCORES the recognised words (deterministic) — client scores are ignored."""
    child = require_child(session, body.child_id)
    existing = attempt_service.find_by_client_id(session, body.client_attempt_id, child.id)
    if existing is not None:
        return attempt_service.attempt_result(session, existing)

    passage = db.get_passage(session, body.passage_id) if body.passage_id is not None else None
    if passage is None or passage.text != body.passage_text:
        passage = session.exec(
            select(Passage).where(Passage.text == body.passage_text, Passage.language == body.language)
        ).first()
    if passage is None:
        passage = db.create_passage(session, body.grade, body.passage_text, source="imported",
                                    language=body.language,
                                    level=levels.get_level(session, child.id, body.language))
    words = [w.model_dump() for w in body.recognised]
    return attempt_service.finalize_attempt(
        session, child, passage, words,
        duration_override_sec=body.duration_sec,
        client_attempt_id=body.client_attempt_id,
        source="imported",
        started_at=_parse_started(body.started_at),
    )
