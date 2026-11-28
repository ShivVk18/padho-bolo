from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlmodel import Session

from app import db
from app.routes.common import child_out, require_child
from app.routes.errors import ApiError
from app.schemas import ChildCreate, ChildOut, DeletedOut

router = APIRouter(tags=["children"])


@router.post("/children", status_code=201, response_model=ChildOut)
def create_child(body: ChildCreate, session: Session = Depends(db.get_session)) -> dict:
    name, avatar = body.name.strip(), body.avatar.strip()
    if not name or not avatar:
        raise ApiError("invalid_request", 422, message_en="name and avatar must not be blank.")
    return child_out(db.create_child(session, name=name, grade=body.grade, avatar=avatar))


@router.get("/children", response_model=list[ChildOut])
def list_children(session: Session = Depends(db.get_session)) -> list[dict]:
    return [child_out(c) for c in sorted(db.list_children(session), key=lambda c: c.id)]


@router.delete("/children/{child_id}", response_model=DeletedOut)
def delete_child(child_id: int, session: Session = Depends(db.get_session)) -> dict:
    if not db.delete_child_cascade(session, child_id):
        raise ApiError("child_not_found")
    return {"deleted": True}
