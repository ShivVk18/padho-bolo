from __future__ import annotations

import time

from fastapi import APIRouter
from sqlalchemy import text
from sqlmodel import Session

from app import asr, db, feedback, tts
from app.config import settings
from app.schemas import Health

router = APIRouter(tags=["health"])
_STARTED = time.monotonic()


def _db_ok() -> bool:
    try:
        with Session(db.engine) as s:
            s.exec(text("SELECT 1"))  # type: ignore[call-overload]
        return True
    except Exception:  # noqa: BLE001
        return False


@router.get("/health", response_model=Health)
def health() -> Health:  # sync: the (cached, 1 s) Ollama probe runs in the threadpool
    whisper = asr.status()
    db_state = "ok" if _db_ok() else "error"
    return Health(
        status="ok" if whisper == "ready" and db_state == "ok" else "degraded",
        whisper=whisper,
        live=asr.live_status(),
        llm="available" if feedback.llm_available() else "unavailable",
        db=db_state,
        whisper_model="mock" if settings.ASR_MOCK else settings.WHISPER_MODEL,
        live_model="mock" if settings.ASR_MOCK else f"hi:{asr.live_model_name('hi')}, en:{asr.live_model_name('en')}",
        asr_mock=settings.ASR_MOCK,
        tts=tts.status() if tts.status() in ("sarvam", "piper") else "none",
        version=settings.VERSION,
        uptime_sec=int(time.monotonic() - _STARTED),
    )
