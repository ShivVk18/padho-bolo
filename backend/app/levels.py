"""Reading levels 1..5 per child per language (Agent 3 — STUB from LEAD).

Rules: contracts/api.md "Learning-loop rules". The LEAD stub keeps everyone at
level 1 and never changes it; Agent 3 replaces the bodies (keep the signatures).
"""
from __future__ import annotations

from typing import Any, Optional

from sqlmodel import Session

from app.models import Attempt, Child, ChildLevel

MAX_LEVEL = 5
RULE_HI = "लगातार 3 कहानियाँ हरे रंग में और 90% सही पढ़ने पर अगला लेवल।"
RULE_EN = "Read 3 stories in a row in the green band with 90% accuracy to reach the next level."


def get_level(session: Session, child_id: int, language: str) -> int:
    row = session.get(ChildLevel, (child_id, language))
    return int(row.level) if row is not None else 1


def level_info(session: Session, child: Child, language: str) -> dict[str, Any]:
    return {
        "language": language,
        "grade": int(child.grade),
        "level": get_level(session, child.id, language),
        "max_level": MAX_LEVEL,
        "progress_to_next": 0.0,
        "rule_hi": RULE_HI,
        "rule_en": RULE_EN,
    }


def apply_attempt(session: Session, child: Child, attempt: Attempt) -> Optional[dict[str, Any]]:
    """Called by attempt_service.finalize_attempt AFTER the attempt is saved.

    Returns a LevelChange dict {"from","to","direction","message_hi","message_en"} or None.
    """
    return None
