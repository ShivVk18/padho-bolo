"""Padho Bolo FastAPI application (Agent 2).

Run from ``backend/``:  ``uvicorn app.main:app --port 8000``
"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import asr, db, live
from app.config import settings
from app.routes import assess, attempts, children, dashboard, health, level, passages, practice, progress, ws
from app.routes.errors import install_error_handlers

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("padho")


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init_db()  # create tables + seed passages if empty
    if settings.ASR_PRELOAD:
        asr.start_background_load()  # /api/health reports "loading" until ready
    live.start()  # fast live model in the background (A2; no-op with ASR_MOCK / LIVE_ENABLED=0 / no preload)
    log.info("Padho Bolo backend %s started (whisper=%s, live=%s, mock=%s, llm=%s/%s)", settings.VERSION,
             settings.WHISPER_MODEL, settings.LIVE_WHISPER_MODEL, settings.ASR_MOCK, "on" if settings.LLM_ENABLED else "off", settings.OLLAMA_MODEL)
    yield
    live.shutdown()


app = FastAPI(title="Padho Bolo API", version=settings.VERSION, lifespan=lifespan)

_origins = settings.cors_origins_list
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_credentials="*" not in _origins,  # credentials can't be combined with a wildcard
    allow_methods=["*"],
    allow_headers=["*"],
)
install_error_handlers(app)

for _module in (health, children, passages, assess, attempts, progress, practice, level, dashboard, ws):
    app.include_router(_module.router, prefix="/api")


@app.get("/", include_in_schema=False)
def root() -> dict:
    return {"name": "Padho Bolo API", "version": settings.VERSION, "health": "/api/health", "docs": "/docs"}
