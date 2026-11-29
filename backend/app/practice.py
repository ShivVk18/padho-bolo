"""Practice of difficult words (Agent 3 — STUB from LEAD; keep the signatures)."""
from __future__ import annotations

from datetime import datetime
from typing import Any, Optional

from sqlmodel import Session

from app.models import Child


def practice_words(session: Session, child_id: int, language: str, now: Optional[datetime] = None) -> list[dict[str, Any]]:
    """Up to 5 {"word","reason","times"} — see contracts/api.md."""
    return []


def check_word(session: Session, child: Child, word: str, recognised: list[dict], language: str) -> dict[str, Any]:
    """Compare recognised words to the target, update PracticeStat, return PracticeResult."""
    raise NotImplementedError
