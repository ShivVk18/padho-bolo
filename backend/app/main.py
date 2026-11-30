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
from fastapi import Depends

from app import auth as auth_logic
from app.routes import assess, attempts, auth, children, dashboard, health, level, passages, practice, progress, tts, ws
from app.routes.errors import install_error_handlers

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("padho")


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init_db()  # create tables + seed passages if empty
    if settings.ASR_PRELOAD:
        asr.start_background_load()  # /api/health reports "loading" until ready
    live.start()  # fast live model in the background (A2; no-op with ASR_MOCK / LIVE_ENABLED=0 / no preload)
    log.info("Padho Bolo backend %s started (whisper=%s, live=%s, mock=%s, llm=%s/%s/%s)", settings.VERSION,
             settings.WHISPER_MODEL, settings.LIVE_WHISPER_MODEL, settings.ASR_MOCK,
             "on" if settings.LLM_ENABLED else "off", settings.llm_provider, settings.llm_model)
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

# Public: health, auth, the reading WebSocket (it checks the token itself — browsers can't set headers).
for _module in (health, auth, ws, tts):
    app.include_router(_module.router, prefix="/api")
# Everything about children needs a logged-in parent (v4); require_child enforces ownership.
for _module in (children, passages, assess, attempts, progress, practice, level, dashboard):
    app.include_router(_module.router, prefix="/api", dependencies=[Depends(auth_logic.require_user)])


def _mount_frontend(directory: str) -> None:
    """Serve the built web app (single-container demo). Real files are served as-is; every other
    non-API path gets index.html so the React router can handle it (deep links, refresh)."""
    from pathlib import Path

    from fastapi import HTTPException
    from fastapi.responses import FileResponse

    root_dir = Path(directory).resolve()

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            raise HTTPException(status_code=404)
        target = (root_dir / path).resolve()
        if path and target.is_file() and root_dir in target.parents:
            headers = {"Cache-Control": "public, max-age=31536000, immutable"} if path.startswith("assets/") else {}
            return FileResponse(target, headers=headers)
        return FileResponse(root_dir / "index.html", headers={"Cache-Control": "no-cache"})


if settings.FRONTEND_DIR:
    _mount_frontend(settings.FRONTEND_DIR)
else:

    @app.get("/", include_in_schema=False)
    def root() -> dict:
        return {"name": "Padho Bolo API", "version": settings.VERSION, "health": "/api/health", "docs": "/docs"}
