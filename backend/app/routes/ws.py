"""WS /api/ws/read (Agent 2). Protocol: contracts/ws-protocol.md; logic in app.live."""
from __future__ import annotations

from fastapi import APIRouter, WebSocket

from app import live

router = APIRouter(tags=["live"])


@router.websocket("/ws/read")
async def ws_read(websocket: WebSocket) -> None:
    await live.handle(websocket)
