"""Parent accounts (v4): password hashing, sessions and the per-request current parent.

- Passwords: stdlib ``hashlib.scrypt`` (n=2**14, r=8, p=1, 16-byte salt), stored as
  ``scrypt$n$r$p$salt_hex$hash_hex``. No external service, no API keys.
- Sessions: a random 32-byte bearer token is returned once; only its SHA-256 is stored, with an expiry.
- Every child-scoped route depends on ``require_user``; it records the parent for the request in a
  context variable, and ``app.routes.common.require_child`` refuses other parents' children (404).
- ``AUTH_REQUIRED=false`` (tests / single-device kiosk) keeps the v3 open behaviour.
"""
from __future__ import annotations

import contextvars
import hashlib
import hmac
import re
import secrets
import time
from collections import defaultdict, deque
from datetime import timedelta
from typing import Optional

from fastapi import Request
from sqlmodel import Session, col, delete, select

from app import db
from app.config import settings
from app.models import AuthSession, Child, User, utcnow
from app.routes.errors import ApiError

current_user_id: contextvars.ContextVar[Optional[int]] = contextvars.ContextVar("current_user_id", default=None)

_N, _R, _P = 2**14, 8, 1
_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_PHONE = re.compile(r"^\+?\d{10,13}$")


# ---- passwords ---------------------------------------------------------------


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P, dklen=32)
    return f"scrypt${_N}${_R}${_P}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algo, n, r, p, salt, digest = stored.split("$")
        if algo != "scrypt":
            return False
        got = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=int(n), r=int(r), p=int(p), dklen=32)
        return hmac.compare_digest(got.hex(), digest)
    except (ValueError, TypeError):
        return False


def normalise_login(login: str) -> Optional[str]:
    """Email (lowercased) or phone (digits, optional +). None if neither."""
    v = (login or "").strip().lower().replace(" ", "").replace("-", "")
    if _EMAIL.match(v) or _PHONE.match(v):
        return v
    return None


# ---- sessions ----------------------------------------------------------------


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_session(session: Session, user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    session.add(AuthSession(token_hash=_token_hash(token), user_id=user_id,
                            expires_at=utcnow() + timedelta(days=settings.SESSION_DAYS)))
    session.commit()
    return token


def user_for_token(session: Session, token: Optional[str]) -> Optional[User]:
    if not token:
        return None
    row = session.get(AuthSession, _token_hash(token))
    if row is None or row.expires_at < utcnow():
        return None
    return session.get(User, row.user_id)


def end_session(session: Session, token: Optional[str]) -> None:
    if token:
        session.exec(delete(AuthSession).where(col(AuthSession.token_hash) == _token_hash(token)))  # type: ignore[call-overload]
        session.commit()


def bearer_token(request: Request) -> Optional[str]:
    h = request.headers.get("authorization", "")
    if h.lower().startswith("bearer "):
        return h[7:].strip() or None
    return None


def claim_legacy_children(session: Session, user_id: int) -> int:
    """Children created before accounts existed (user_id NULL) go to the first parent who registers."""
    rows = list(session.exec(select(Child).where(col(Child.user_id).is_(None))).all())
    for c in rows:
        c.user_id = user_id
        session.add(c)
    session.commit()
    return len(rows)


# ---- request dependency ----------------------------------------------------------


async def require_user(request: Request) -> Optional[int]:
    """Router dependency. Async on purpose: the context variable must be set in the request's own
    context so sync endpoints (run in the threadpool with a copied context) see it."""
    if not settings.AUTH_REQUIRED:
        current_user_id.set(None)
        return None
    with Session(db.engine) as s:
        user = user_for_token(s, bearer_token(request))
    if user is None:
        raise ApiError("auth_required")
    current_user_id.set(user.id)
    return user.id


def owns(child: Child) -> bool:
    """True when auth is off, or the child belongs to the current parent."""
    if not settings.AUTH_REQUIRED:
        return True
    uid = current_user_id.get()
    return uid is not None and child.user_id == uid


# ---- login throttling (in memory; per login, 10 failures / 10 minutes) ------------

_FAILS: dict[str, deque[float]] = defaultdict(deque)
_WINDOW, _MAX_FAILS = 600.0, 10


def too_many_failures(login: str) -> bool:
    q = _FAILS[login]
    now = time.monotonic()
    while q and now - q[0] > _WINDOW:
        q.popleft()
    return len(q) >= _MAX_FAILS


def note_failure(login: str) -> None:
    _FAILS[login].append(time.monotonic())


def reset_failures(login: Optional[str] = None) -> None:
    if login is None:
        _FAILS.clear()
    else:
        _FAILS.pop(login, None)
