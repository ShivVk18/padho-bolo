"""POST /api/auth/register · /login · /logout, GET /api/auth/me (v4 parent accounts)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from app import auth, db
from app.models import User
from app.routes.common import iso_z
from app.routes.errors import ApiError

router = APIRouter(tags=["auth"])


class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    login: str = Field(min_length=3, max_length=120, description="email or 10-digit phone")
    password: str = Field(min_length=8, max_length=200)


class LoginIn(BaseModel):
    login: str = Field(min_length=3, max_length=120)
    password: str = Field(min_length=1, max_length=200)


def user_out(u: User) -> dict:
    return {"id": u.id, "name": u.name, "login": u.login, "created_at": iso_z(u.created_at)}


@router.post("/auth/register", status_code=201)
def register(body: RegisterIn, session: Session = Depends(db.get_session)) -> dict:
    login = auth.normalise_login(body.login)
    name = body.name.strip()
    if login is None:
        raise ApiError("login_invalid")
    if not name:
        raise ApiError("invalid_request", 422, message_en="name must not be blank.")
    if session.exec(select(User).where(User.login == login)).first() is not None:
        raise ApiError("login_taken")
    first = session.exec(select(User).limit(1)).first() is None
    user = User(name=name, login=login, password_hash=auth.hash_password(body.password))
    session.add(user)
    session.commit()
    session.refresh(user)
    claimed = auth.claim_legacy_children(session, user.id) if first else 0
    return {"token": auth.create_session(session, user.id), "user": user_out(user), "claimed_children": claimed}


@router.post("/auth/login")
def login(body: LoginIn, session: Session = Depends(db.get_session)) -> dict:
    login_id = auth.normalise_login(body.login) or body.login.strip().lower()
    if auth.too_many_failures(login_id):
        raise ApiError("login_throttled")
    user = session.exec(select(User).where(User.login == login_id)).first()
    if user is None or not auth.verify_password(body.password, user.password_hash):
        auth.note_failure(login_id)
        raise ApiError("login_failed")
    auth.reset_failures(login_id)
    return {"token": auth.create_session(session, user.id), "user": user_out(user)}


@router.post("/auth/logout")
def logout(request: Request, session: Session = Depends(db.get_session)) -> dict:
    auth.end_session(session, auth.bearer_token(request))
    return {"ok": True}


@router.get("/auth/me")
def me(request: Request, session: Session = Depends(db.get_session)) -> dict:
    user = auth.user_for_token(session, auth.bearer_token(request))
    if user is None:
        raise ApiError("auth_required")
    return user_out(user)
