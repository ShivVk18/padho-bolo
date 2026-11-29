from __future__ import annotations

from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query
from sqlmodel import Session

from app import db
from app import passages as passage_logic
from app.routes.common import passage_out, require_child
from app.routes.errors import ApiError
from app.schemas import PassageOut

router = APIRouter(tags=["passages"])


@router.get("/passages/next", response_model=PassageOut)
def next_passage(
    child_id: int = Query(...),
    language: Optional[Literal["hi", "en"]] = Query(None, description="Defaults to the child's reading_language"),
    session: Session = Depends(db.get_session),
) -> dict:
    child = require_child(session, child_id)
    lang = language or child.reading_language or "hi"
    p = passage_logic.next_passage(session, child, lang)
    if p is None:
        raise ApiError("passage_not_found", message_en=f"No {lang} passages for grade {child.grade}.")
    return passage_out(p)


@router.get("/passages/{passage_id}", response_model=PassageOut)
def get_passage(passage_id: int, session: Session = Depends(db.get_session)) -> dict:
    p = db.get_passage(session, passage_id)
    if p is None:
        raise ApiError("passage_not_found")
    return passage_out(p)
