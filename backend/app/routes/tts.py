"""GET /api/tts?text=&lang= → audio/wav of the app's own spoken message (v4; never a child's audio)."""
from __future__ import annotations

import asyncio
from typing import Literal

from fastapi import APIRouter, Query
from fastapi.responses import Response

from app import tts
from app.routes.errors import ApiError

router = APIRouter(tags=["tts"])


@router.get("/tts")
async def speak(text: str = Query(..., min_length=1, max_length=tts.MAX_CHARS),
                lang: Literal["hi", "en"] = Query("hi")) -> Response:
    try:
        audio, provider = await asyncio.to_thread(tts.synthesize, text, lang)
    except tts.TtsUnavailable as e:
        raise ApiError("tts_unavailable") from e
    return Response(audio, media_type="audio/wav",
                    headers={"Cache-Control": "public, max-age=604800", "X-TTS-Provider": provider})
