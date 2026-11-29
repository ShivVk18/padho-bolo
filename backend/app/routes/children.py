from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlmodel import Session

from app import auth, db
from app.routes.common import child_out, require_child
from app.routes.errors import ApiError
from app.schemas import ChildCreate, ChildOut, ChildUpdate, DeletedOut

router = APIRouter(tags=["children"])


@router.post("/children", status_code=201, response_model=ChildOut)
def create_child(body: ChildCreate, session: Session = Depends(db.get_session)) -> dict:
    name, avatar = body.name.strip(), body.avatar.strip()
    if not name or not avatar:
        raise ApiError("invalid_request", 422, message_en="name and avatar must not be blank.")
    child = db.create_child(session, name=name, grade=body.grade, avatar=avatar,
                            reading_language=body.reading_language)
    owner = auth.current_user_id.get()
    if owner is not None:  # v4: the child belongs to the logged-in parent
        child.user_id = owner
        session.add(child)
        session.commit()
        session.refresh(child)
    return child_out(child)


@router.get("/children", response_model=list[ChildOut])
def list_children(session: Session = Depends(db.get_session)) -> list[dict]:
    mine = [c for c in db.list_children(session) if auth.owns(c)]
    return [child_out(c) for c in sorted(mine, key=lambda c: c.id)]


@router.get("/children/{child_id}", response_model=ChildOut)
def get_child(child_id: int, session: Session = Depends(db.get_session)) -> dict:
    return child_out(require_child(session, child_id))


@router.patch("/children/{child_id}", response_model=ChildOut)
def update_child(child_id: int, body: ChildUpdate, session: Session = Depends(db.get_session)) -> dict:
    """Change name / grade / avatar / reading_language (e.g. switch the child to reading English)."""
    fields = body.model_dump(exclude_none=True)
    for key in ("name", "avatar"):
        if key in fields:
            fields[key] = fields[key].strip()
            if not fields[key]:
                raise ApiError("invalid_request", 422, message_en=f"{key} must not be blank.")
    require_child(session, child_id)  # ownership
    child = db.update_child(session, child_id, **fields)
    if child is None:
        raise ApiError("child_not_found")
    return child_out(child)


@router.delete("/children/{child_id}", response_model=DeletedOut)
def delete_child(child_id: int, session: Session = Depends(db.get_session)) -> dict:
    require_child(session, child_id)  # ownership
    if not db.delete_child_cascade(session, child_id):
        raise ApiError("child_not_found")
    return {"deleted": True}
