from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlmodel import Session

from app import db
from app import passages as passage_logic
from app.routes.common import passage_out, require_child
from app.routes.errors import ApiError
from app.schemas import PassageOut

router = APIRouter(tags=["passages"])


@router.get("/passages/next", response_model=PassageOut)
def next_passage(child_id: int = Query(...), session: Session = Depends(db.get_session)) -> dict:
    child = require_child(session, child_id)
    p = passage_logic.next_passage(session, child)
    if p is None:
        raise ApiError("passage_not_found", message_en=f"No passages for grade {child.grade}.")
    return passage_out(p)
