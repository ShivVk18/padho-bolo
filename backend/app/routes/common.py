"""Small helpers shared by the route modules."""
from __future__ import annotations

from datetime import datetime, timezone

from app import db
from app.routes.errors import ApiError


def iso_z(dt: datetime | None) -> str:
    """Naive-UTC (or aware) datetime -> ISO-8601 UTC string ending in "Z"."""
    if dt is None:
        return ""
    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt.isoformat(timespec="milliseconds") + "Z"


def child_out(child) -> dict:
    return {
        "id": child.id,
        "name": child.name,
        "grade": int(child.grade),
        "avatar": child.avatar,
        "reading_language": getattr(child, "reading_language", None) or "hi",
        "created_at": iso_z(child.created_at),
    }


def passage_out(p) -> dict:
    return {"id": p.id, "grade": int(p.grade), "language": getattr(p, "language", None) or "hi",
            "text": p.text, "source": p.source, "level": int(getattr(p, "level", None) or 1)}


def require_child(session, child_id: int):
    """The child, if it exists AND belongs to the current parent (v4 accounts); else child_not_found."""
    from app import auth

    child = db.get_child(session, child_id)
    if child is None or not auth.owns(child):
        raise ApiError("child_not_found")
    return child
