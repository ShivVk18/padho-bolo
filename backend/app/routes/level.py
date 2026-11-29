"""GET /api/children/{id}/level (Agent 3)."""
from __future__ import annotations

from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query
from sqlmodel import Session

from app import db, levels
from app.routes.common import require_child
from app.schemas import LevelInfo

router = APIRouter(tags=["level"])


@router.get("/children/{child_id}/level", response_model=LevelInfo)
def get_level(
    child_id: int,
    language: Optional[Literal["hi", "en"]] = Query(None, description="Defaults to the child's reading_language"),
    session: Session = Depends(db.get_session),
) -> dict:
    child = require_child(session, child_id)
    return levels.level_info(session, child, language or child.reading_language or "hi")
