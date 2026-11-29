"""Dashboard + all-children overview (Agent 4 — STUB from LEAD; keep the signatures)."""
from __future__ import annotations

from datetime import datetime
from typing import Any, Optional

from sqlmodel import Session

from app.models import Child


def build_dashboard(session: Session, child: Child, language: str, now: Optional[datetime] = None) -> dict[str, Any]:
    """DashboardData — contracts/types.ts."""
    raise NotImplementedError


def build_overview(session: Session, now: Optional[datetime] = None) -> dict[str, Any]:
    """Overview — contracts/types.ts."""
    raise NotImplementedError
