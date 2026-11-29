"""Reading levels 1..5 per child per reading language (Agent 3).

Rules (contracts/api.md "Learning-loop rules" → Levels):
- Everyone starts at level 1; the level is stored per (child, language) in ``ChildLevel``.
- **Up**: the last 3 attempts in that language were all read AT the current level, all in the
  green band and each with accuracy ≥ 0.90 → level + 1 (max 5). Because only attempts at the
  current level count, the streak restarts after every change.
- **Down** (gentle): the last 3 attempts at the current level were all red → level − 1 (min 1).
  It is never announced negatively: "आज आसान कहानी पढ़ेंगे।".
- ``progress_to_next`` = qualifying streak / 3 (1.0 at the top level).

"Last attempts" are ordered by id (processing order), so offline imports with older
``started_at`` are levelled in the order they reach the server.
"""
from __future__ import annotations

from typing import Any, Optional

from sqlmodel import Session, col, select

from app.models import Attempt, Child, ChildLevel, utcnow

MAX_LEVEL = 5
MIN_LEVEL = 1
STREAK_NEEDED = 3
UP_MIN_ACCURACY = 0.90
RULE_HI = "लगातार 3 कहानियाँ हरे रंग में और 90% सही पढ़ने पर अगला लेवल।"
RULE_EN = "Read 3 stories in a row in the green band with 90% accuracy to reach the next level."
DOWN_HI = "आज आसान कहानी पढ़ेंगे।"
DOWN_EN = "Today we will read an easier story."


def up_message_hi(name: str, level: int) -> str:
    return f"बधाई हो! {name} अब लेवल {level} पर है!"


def up_message_en(name: str, level: int) -> str:
    return f"Congratulations! {name} is now on level {level}!"


def _clamp(level: int) -> int:
    return max(MIN_LEVEL, min(MAX_LEVEL, int(level)))


def get_level(session: Session, child_id: int, language: str) -> int:
    row = session.get(ChildLevel, (child_id, language))
    return _clamp(row.level) if row is not None else MIN_LEVEL


def set_level(session: Session, child_id: int, language: str, level: int) -> ChildLevel:
    row = session.get(ChildLevel, (child_id, language))
    if row is None:
        row = ChildLevel(child_id=child_id, language=language)
    row.level = _clamp(level)
    row.updated_at = utcnow()
    session.add(row)
    session.commit()
    session.refresh(row)
    return row


def _recent(session: Session, child_id: int, language: str, n: int = STREAK_NEEDED) -> list[Attempt]:
    """Last ``n`` attempts in ``language``, newest first (by id)."""
    stmt = (
        select(Attempt)
        .where(Attempt.child_id == child_id, Attempt.language == language)
        .order_by(col(Attempt.id).desc())
        .limit(n)
    )
    return list(session.exec(stmt).all())


def qualifies(attempt: Attempt) -> bool:
    return attempt.band == "green" and float(attempt.accuracy or 0.0) >= UP_MIN_ACCURACY


def qualifying_streak(session: Session, child_id: int, language: str, level: Optional[int] = None) -> int:
    """Consecutive newest attempts at the current level that count towards the next level (0..3)."""
    lv = get_level(session, child_id, language) if level is None else level
    streak = 0
    for a in _recent(session, child_id, language):
        if int(a.level or 1) != lv or not qualifies(a):
            break
        streak += 1
    return streak


def level_info(session: Session, child: Child, language: str) -> dict[str, Any]:
    level = get_level(session, child.id, language)
    if level >= MAX_LEVEL:
        progress = 1.0
    else:
        progress = round(qualifying_streak(session, child.id, language, level) / STREAK_NEEDED, 3)
    return {
        "language": language,
        "grade": int(child.grade),
        "level": level,
        "max_level": MAX_LEVEL,
        "progress_to_next": progress,
        "rule_hi": RULE_HI,
        "rule_en": RULE_EN,
    }


def apply_attempt(session: Session, child: Child, attempt: Attempt) -> Optional[dict[str, Any]]:
    """Called by attempt_service.finalize_attempt AFTER the attempt is saved.

    Returns a LevelChange dict {"from","to","direction","message_hi","message_en"} or None.
    """
    language = attempt.language or "hi"
    current = get_level(session, child.id, language)
    last = [a for a in _recent(session, child.id, language) if int(a.level or 1) == current]
    if len(last) < STREAK_NEEDED:
        return None  # a different-level attempt inside the window breaks both streaks

    if all(qualifies(a) for a in last) and current < MAX_LEVEL:
        new = current + 1
        set_level(session, child.id, language, new)
        return {"from": current, "to": new, "direction": "up",
                "message_hi": up_message_hi(child.name, new), "message_en": up_message_en(child.name, new)}
    if all(a.band == "red" for a in last) and current > MIN_LEVEL:
        new = current - 1
        set_level(session, child.id, language, new)
        return {"from": current, "to": new, "direction": "down", "message_hi": DOWN_HI, "message_en": DOWN_EN}
    return None
