from __future__ import annotations

import asyncio
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import JSONResponse
from sqlmodel import Session

from app import asr, attempt_service, db
from app.audio import prepared_audio
from app.config import settings
from app.routes.common import require_child
from app.routes.errors import ApiError
from app.schemas import AssessResult

router = APIRouter(tags=["assess"])


def _ensure_asr_ready() -> None:
    st = asr.status()
    if st == "ready":
        return
    if st == "error":
        raise ApiError("asr_error")
    if not settings.ASR_PRELOAD:  # lazy mode: kick off loading on first use
        asr.start_background_load()
    raise ApiError("asr_loading")


@router.post("/assess", response_model=AssessResult)
async def assess(
    audio: UploadFile = File(...),
    child_id: int = Form(...),
    passage_id: int = Form(...),
    live_session_id: Optional[str] = Form(None),  # informational (WS fallback)
    client_attempt_id: Optional[str] = Form(None, max_length=64),
    session: Session = Depends(db.get_session),
):
    child = require_child(session, child_id)
    passage = db.get_passage(session, passage_id)
    if passage is None:
        raise ApiError("passage_not_found")
    # Idempotent retry (e.g. WS dropped after the attempt was saved): no second transcription.
    existing = attempt_service.find_by_client_id(session, client_attempt_id, child.id)
    if existing is not None:
        return JSONResponse(attempt_service.attempt_result(session, existing))
    _ensure_asr_ready()
    language = passage.language or "hi"  # the passage decides the language: Whisper, scoring bands, stats

    # Audio exists only inside this block; the temp dir is removed on exit (also on errors).
    async with prepared_audio(audio) as prepared:
        try:
            words = await asyncio.to_thread(asr.transcribe, prepared.wav_path, language, passage.text, "final")
        except asr.AsrNotReady as e:
            raise ApiError("asr_loading") from e

    body = await asyncio.to_thread(_finalize, child.id, passage.id, words, client_attempt_id)
    return JSONResponse(body)


def _finalize(child_id: int, passage_id: int, words: list[dict], client_attempt_id: Optional[str]) -> dict:
    # Own session: this runs in a worker thread.
    with Session(db.engine) as s:
        child = db.get_child(s, child_id)
        passage = db.get_passage(s, passage_id)
        return attempt_service.finalize_attempt(s, child, passage, words,
                                                client_attempt_id=client_attempt_id, source="upload")
