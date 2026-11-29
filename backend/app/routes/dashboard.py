"""GET /api/children/{id}/dashboard, GET /api/dashboard/overview (Agent 4)."""
from __future__ import annotations

from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query
from sqlmodel import Session

from app import dashboard, db
from app.routes.common import require_child
from app.schemas import DashboardData, Overview

router = APIRouter(tags=["dashboard"])


@router.get("/children/{child_id}/dashboard", response_model=DashboardData)
def child_dashboard(
    child_id: int,
    language: Optional[Literal["hi", "en"]] = Query(None, description="Defaults to the child's reading_language"),
    session: Session = Depends(db.get_session),
) -> dict:
    child = require_child(session, child_id)
    return dashboard.build_dashboard(session, child, language or child.reading_language or "hi")


@router.get("/dashboard/overview", response_model=Overview)
def overview(session: Session = Depends(db.get_session)) -> dict:
    from app import auth

    # v4: a parent sees only their own children (auth off → every child, as in v3)
    return dashboard.build_overview(session, user_id=auth.current_user_id.get())
