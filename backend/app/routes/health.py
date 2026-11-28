from __future__ import annotations

from fastapi import APIRouter

from app import asr, feedback
from app.config import settings
from app.schemas import Health

router = APIRouter(tags=["health"])


@router.get("/health", response_model=Health)
def health() -> Health:  # sync: the (cached, 1 s) Ollama probe runs in the threadpool
    return Health(
        whisper=asr.status(),
        llm="available" if feedback.llm_available() else "unavailable",
        version=settings.VERSION,
    )
