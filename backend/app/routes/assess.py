from __future__ import annotations

import asyncio

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import JSONResponse
from sqlmodel import Session

from app import asr, db, feedback, scoring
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
    session: Session = Depends(db.get_session),
):
    child = require_child(session, child_id)
    passage = db.get_passage(session, passage_id)
    if passage is None:
        raise ApiError("passage_not_found")
    _ensure_asr_ready()
    language = passage.language or "hi"  # the passage decides the language: Whisper, scoring bands, stats

    # Audio exists only inside this block; the temp dir is removed on exit (also on errors).
    async with prepared_audio(audio) as prepared:
        try:
            words = await asyncio.to_thread(asr.transcribe, prepared.wav_path, language)
        except asr.AsrNotReady as e:
            raise ApiError("asr_loading") from e

    transcript = " ".join(w["word"] for w in words)
    result = scoring.score(passage.text, words, grade=int(child.grade), language=language)

    # change_vs_last: vs the previous attempt in the SAME language, computed BEFORE saving this one.
    previous = db.last_attempt(session, child.id, language)
    change_vs_last = int(result["cwpm"]) - int(previous.cwpm) if previous is not None else None

    attempt = db.save_attempt(session, child.id, passage.id, result, transcript,
                              feedback_text="", feedback_source="template", language=language)
    # Feedback after saving so the streak includes today's reading.
    streak = db.streak_days(session, child.id)
    fb_args = (child.name, int(result["cwpm"]), change_vs_last, list(result["difficult_words"]),
               str(result["band"]), streak, int(result["correct"]), language)
    text, source = await asyncio.to_thread(feedback.attempt_feedback_hi, *fb_args)
    text_en = feedback.template_feedback_en(*fb_args)
    attempt.feedback_text, attempt.feedback_source = text, source
    session.add(attempt)
    session.commit()

    body = AssessResult(
        attempt_id=attempt.id,
        language=language,
        transcript=transcript,
        word_results=result["word_results"],
        insertions=result["insertions"],
        correct=result["correct"],
        total=result["total"],
        cwpm=result["cwpm"],
        accuracy=result["accuracy"],
        duration_sec=result["duration_sec"],
        long_pauses=result["long_pauses"],
        difficult_words=result["difficult_words"],
        band=result["band"],
        change_vs_last=change_vs_last,
        feedback_text_hi=text,
        feedback_text_en=text_en,
        feedback_source=source,
    ).model_dump()
    # `heard` is omitted (not null) for skipped words; change_vs_last stays null on first attempt.
    body["word_results"] = [{k: v for k, v in wr.items() if not (k == "heard" and v is None)}
                            for wr in body["word_results"]]
    return JSONResponse(body)
