"""GET /api/children/{id}/practice, POST /api/practice (Agent 3).

The practice check reuses the /assess audio pipeline: app.audio.prepared_audio (temp files are
deleted on exit, always) → asr.transcribe(mode="word"). ``expected_text`` is only used by the mock.
"""
from __future__ import annotations

import asyncio
from typing import Literal, Optional

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from fastapi.responses import JSONResponse
from sqlmodel import Session

from app import asr, db, practice
from app.audio import prepared_audio
from app.routes.assess import _ensure_asr_ready
from app.routes.common import require_child
from app.routes.errors import ApiError
from app.schemas import PracticeList, PracticeResult

router = APIRouter(tags=["practice"])


@router.get("/children/{child_id}/practice", response_model=PracticeList)
def practice_list(
    child_id: int,
    language: Optional[Literal["hi", "en"]] = Query(None, description="Defaults to the child's reading_language"),
    session: Session = Depends(db.get_session),
) -> dict:
    child = require_child(session, child_id)
    lang = language or child.reading_language or "hi"
    return {"language": lang, "words": practice.practice_words(session, child.id, lang)}


@router.post("/practice", response_model=PracticeResult)
async def practice_check(
    audio: UploadFile = File(...),
    child_id: int = Form(...),
    word: str = Form(""),
    language: Optional[Literal["hi", "en"]] = Form(None),
    session: Session = Depends(db.get_session),
):
    child = require_child(session, child_id)
    target = practice.clean_word(word)
    if target is None:
        raise ApiError("word_invalid")
    lang = language or child.reading_language or "hi"
    _ensure_asr_ready()

    async with prepared_audio(audio) as prepared:
        try:
            words = await asyncio.to_thread(asr.transcribe, prepared.wav_path, lang, target, "word")
        except asr.AsrNotReady as e:
            raise ApiError("asr_loading") from e

    body = await asyncio.to_thread(_check, child.id, target, words, lang)
    return JSONResponse(body)


def _check(child_id: int, word: str, words: list[dict], language: str) -> dict:
    with Session(db.engine) as s:  # own session: worker thread
        child = db.get_child(s, child_id)
        return practice.check_word(s, child, word, words, language)
