"""Real-time reading sessions for WS /api/ws/read (Agent 2). Spec: contracts/ws-protocol.md.

HYBRID design:
* LIVE layer — every LIVE_INTERVAL_SEC the last LIVE_WINDOW_SEC of audio is transcribed with the
  fast live model (thread pool; a tick is SKIPPED if the previous one is still running) and merged
  into an incremental alignment (app.live_align) → {"type":"partial"}. Never a score.
* FINAL layer — on stop / silence / max duration the WHOLE buffer is transcribed with the main
  model (same settings as POST /api/assess) and app.attempt_service.finalize_attempt saves it.

Privacy: audio lives only in ``ReadingSession.pcm`` (a bytearray in memory). It is cleared after
the final pass, on cancel, on error and on disconnect, and never written to disk.
"""
from __future__ import annotations

import asyncio
import contextlib
import json
import logging
import threading
import time
import uuid
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Optional

import numpy as np
from sqlmodel import Session
from starlette.websockets import WebSocket, WebSocketDisconnect, WebSocketState

from app import asr, attempt_service, db
from app.config import settings
from app.live_align import LiveAligner, LiveWord, merge_words, to_live_words
from app.routes.errors import MESSAGES

log = logging.getLogger("padho.live")

SAMPLE_RATE = 16000
BYTES_PER_SEC = SAMPLE_RATE * 2
# RMS (fraction of full scale) of a frame that counts as speech for the silence auto-stop.
SPEECH_RMS = 0.02
# Don't bother transcribing a window shorter than this.
MIN_LIVE_AUDIO_SEC = 0.5

CLOSE_NORMAL, CLOSE_POLICY, CLOSE_INTERNAL, CLOSE_TRY_AGAIN = 1000, 1008, 1011, 1013

ERROR_CLOSE = {
    "BUSY": CLOSE_TRY_AGAIN,
    "child_not_found": CLOSE_POLICY,
    "auth_required": CLOSE_POLICY,
    "passage_not_found": CLOSE_POLICY,
    "bad_message": CLOSE_POLICY,
    "asr_loading": CLOSE_TRY_AGAIN,
    "asr_error": CLOSE_INTERNAL,
    "idle_timeout": CLOSE_NORMAL,
    "internal_error": CLOSE_INTERNAL,
}
_EXTRA_MESSAGES = {
    "bad_message": ("संदेश समझ नहीं आया। फिर से कोशिश कीजिए।", "Invalid message."),
    "idle_timeout": ("काफ़ी देर से कोई आवाज़ नहीं आई। फिर से शुरू कीजिए।", "No audio for too long."),
}


def error_message(code: str, message_en: Optional[str] = None) -> dict:
    if code in _EXTRA_MESSAGES:
        hi, en = _EXTRA_MESSAGES[code]
    else:
        _status, hi, en = MESSAGES.get(code, MESSAGES["internal_error"])
    return {"type": "error", "code": code, "message_hi": hi, "message_en": message_en or en}


class SessionError(Exception):
    def __init__(self, code: str, message_en: Optional[str] = None):
        super().__init__(code)
        self.code = code
        self.message_en = message_en


# ---------------------------------------------------------------------------
# ReadingSession: one per connection
# ---------------------------------------------------------------------------

@dataclass
class ReadingSession:
    session_id: str
    child_id: int
    passage_id: int
    passage_text: str
    language: str = "hi"
    client_attempt_id: Optional[str] = None
    started_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    pcm: bytearray = field(default_factory=bytearray)
    state: str = "streaming"  # streaming → stopping → done
    speech_started: bool = False
    last_loud_sec: float = 0.0
    transcript: list[LiveWord] = field(default_factory=list)
    aligner: LiveAligner = field(init=False)
    tick_running: bool = False
    ticks_run: int = 0
    ticks_skipped: int = 0
    cleared: bool = False

    def __post_init__(self) -> None:
        self.aligner = LiveAligner(self.passage_text)

    @property
    def buffered_sec(self) -> float:
        return len(self.pcm) / BYTES_PER_SEC

    def add_audio(self, frame: bytes) -> Optional[str]:
        """Append PCM16 LE mono 16 kHz. Returns a stop reason ("silence" | "max_duration") or None."""
        max_bytes = int(settings.MAX_AUDIO_SEC * BYTES_PER_SEC)
        room = max_bytes - len(self.pcm)
        if room <= 0:
            return "max_duration"
        frame = frame[:room - (room % 2)] if len(frame) > room else frame
        if frame:
            samples = np.frombuffer(frame, dtype="<i2").astype(np.float32) / 32768.0
            self.pcm.extend(frame)
            rms = float(np.sqrt(np.mean(samples * samples))) if samples.size else 0.0
            if rms >= SPEECH_RMS:
                self.speech_started = True
                self.last_loud_sec = self.buffered_sec
        if len(self.pcm) >= max_bytes:
            return "max_duration"
        if self.speech_started and self.buffered_sec - self.last_loud_sec >= settings.SILENCE_STOP_SEC:
            return "silence"
        return None

    def window(self) -> tuple[bytes, float]:
        """The last LIVE_WINDOW_SEC of audio (a copy) and its absolute start in seconds."""
        n = int(settings.LIVE_WINDOW_SEC * SAMPLE_RATE) * 2
        start_byte = max(0, len(self.pcm) - n)
        start_byte -= start_byte % 2
        return bytes(self.pcm[start_byte:]), start_byte / BYTES_PER_SEC

    def all_audio(self) -> np.ndarray:
        return pcm_to_float32(bytes(self.pcm))

    def apply_live_words(self, words: list[dict], window_start: float) -> bool:
        """Merge one window's (window-relative) words and re-align. True if the view changed."""
        self.transcript = merge_words(self.transcript, to_live_words(words, window_start), window_start)
        return self.aligner.update(self.transcript)

    def clear(self) -> None:
        """Privacy: drop all audio (and the live transcript) from memory."""
        self.pcm = bytearray()
        self.transcript = []
        self.cleared = True


def pcm_to_float32(data: bytes) -> np.ndarray:
    if not data:
        return np.zeros(0, dtype=np.float32)
    return np.frombuffer(data, dtype="<i2").astype(np.float32) / 32768.0


# ---------------------------------------------------------------------------
# SessionManager: concurrency limit
# ---------------------------------------------------------------------------

class SessionManager:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._slots = 0
        self.active: dict[str, ReadingSession] = {}
        self.recent: deque[ReadingSession] = deque(maxlen=20)  # ended sessions (audio cleared) for tests/debug

    @property
    def open_count(self) -> int:
        return self._slots

    def try_acquire(self) -> bool:
        with self._lock:
            if self._slots >= settings.MAX_LIVE_SESSIONS:
                return False
            self._slots += 1
            return True

    def release(self) -> None:
        with self._lock:
            self._slots = max(0, self._slots - 1)

    def register(self, s: ReadingSession) -> None:
        with self._lock:
            self.active[s.session_id] = s

    def end(self, s: ReadingSession) -> None:
        s.clear()
        with self._lock:
            self.active.pop(s.session_id, None)
            self.recent.append(s)


manager = SessionManager()

_live_pool: Optional[ThreadPoolExecutor] = None


def live_pool() -> ThreadPoolExecutor:
    global _live_pool
    if _live_pool is None:
        _live_pool = ThreadPoolExecutor(max_workers=max(1, settings.MAX_LIVE_SESSIONS), thread_name_prefix="live-asr")
    return _live_pool


def shutdown() -> None:
    global _live_pool
    if _live_pool is not None:
        _live_pool.shutdown(wait=False, cancel_futures=True)
        _live_pool = None


def start() -> None:
    """Lifespan hook: load the live model in the background."""
    if settings.LIVE_ENABLED and settings.ASR_PRELOAD:
        asr.start_live_background_load()


def live_available() -> bool:
    return settings.LIVE_ENABLED and asr.live_status() == "ready"


# ---------------------------------------------------------------------------
# ASR calls (module-level so tests can monkeypatch them)
# ---------------------------------------------------------------------------

def live_transcribe(s: ReadingSession, window: bytes, window_start: float) -> list[dict]:
    """Window-relative words for one live tick (blocking; runs in the live pool)."""
    if settings.ASR_MOCK:
        upto = window_start + len(window) / BYTES_PER_SEC
        words = asr.mock_words(s.passage_text, upto, "live", s.language)
        return [{**w, "start": w["start"] - window_start, "end": w["end"] - window_start}
                for w in words if w["start"] >= window_start]
    return asr.transcribe_array(pcm_to_float32(window), s.language, live=True)


def final_transcribe(s: ReadingSession, audio: np.ndarray) -> list[dict]:
    """Whole-recording words with the main model (blocking; runs in a worker thread)."""
    if settings.ASR_MOCK:
        return asr.mock_words(s.passage_text, audio.size / SAMPLE_RATE, "final", s.language)
    return asr.transcribe_array(audio, s.language, live=False)


def finalize(s: ReadingSession, words: list[dict]) -> dict:
    with Session(db.engine) as dbs:  # own session: worker thread
        child = db.get_child(dbs, s.child_id)
        passage = db.get_passage(dbs, s.passage_id)
        if child is None or passage is None:
            raise SessionError("child_not_found" if child is None else "passage_not_found")
        return attempt_service.finalize_attempt(dbs, child, passage, words, client_attempt_id=s.client_attempt_id,
                                                source="live", started_at=s.started_at)


def _load_ids(child_id: int, passage_id: int, token: Optional[str] = None) -> tuple[str, str]:
    from app import auth

    with Session(db.engine) as dbs:
        child = db.get_child(dbs, child_id)
        if settings.AUTH_REQUIRED:  # v4: the token comes in the start message (browsers can't set WS headers)
            user = auth.user_for_token(dbs, token)
            if user is None:
                raise SessionError("auth_required")
            if child is not None and child.user_id != user.id:
                child = None
        if child is None:
            raise SessionError("child_not_found")
        passage = db.get_passage(dbs, passage_id)
        if passage is None:
            raise SessionError("passage_not_found")
        return passage.text, passage.language or "hi"


# ---------------------------------------------------------------------------
# Connection handler
# ---------------------------------------------------------------------------

class _Conn:
    """One WebSocket connection running the protocol."""

    def __init__(self, ws: WebSocket):
        self.ws = ws
        self.send_lock = asyncio.Lock()
        self.session: Optional[ReadingSession] = None
        self.closed = False
        self.tick_task: Optional[asyncio.Task] = None

    async def send(self, msg: dict) -> bool:
        if self.closed:
            return False
        async with self.send_lock:
            try:
                await self.ws.send_text(json.dumps(msg, ensure_ascii=False))
                return True
            except (WebSocketDisconnect, RuntimeError):
                self.closed = True
                return False

    async def close(self, code: int = CLOSE_NORMAL) -> None:
        if self.closed:
            return
        self.closed = True
        with contextlib.suppress(Exception):
            if self.ws.application_state != WebSocketState.DISCONNECTED:
                await self.ws.close(code)

    async def fail(self, code: str, message_en: Optional[str] = None) -> None:
        await self.send(error_message(code, message_en))
        await self.close(ERROR_CLOSE.get(code, CLOSE_INTERNAL))

    async def receive(self, timeout: float) -> dict:
        msg = await asyncio.wait_for(self.ws.receive(), timeout=timeout)
        if msg.get("type") == "websocket.disconnect":
            raise WebSocketDisconnect(msg.get("code", 1000))
        return msg

    # -- start -------------------------------------------------------------
    async def handshake(self, q_child: Optional[int], q_passage: Optional[int]) -> ReadingSession:
        try:
            msg = await self.receive(settings.WS_START_TIMEOUT_SEC)
        except asyncio.TimeoutError as e:
            raise SessionError("bad_message", "No start message in time.") from e
        if msg.get("text") is None:
            raise SessionError("bad_message", "Audio before ready.")
        data = _parse_json(msg["text"])
        if data.get("type") != "start":
            raise SessionError("bad_message", "The first message must be start.")
        child_id = _int_or_none(data.get("child_id", q_child))
        passage_id = _int_or_none(data.get("passage_id", q_passage))
        if child_id is None or passage_id is None:
            raise SessionError("bad_message", "child_id and passage_id are required.")
        if data.get("sample_rate", SAMPLE_RATE) != SAMPLE_RATE:
            raise SessionError("bad_message", "sample_rate must be 16000.")
        client_attempt_id = data.get("client_attempt_id")
        if client_attempt_id is not None and (not isinstance(client_attempt_id, str) or len(client_attempt_id) > 64):
            raise SessionError("bad_message", "client_attempt_id must be a string of at most 64 characters.")
        session_id = data.get("session_id")
        if not isinstance(session_id, str) or not session_id or len(session_id) > 64:
            session_id = str(uuid.uuid4())

        token = data.get("token") if isinstance(data.get("token"), str) else None
        text, language = await asyncio.to_thread(_load_ids, child_id, passage_id, token)
        st = asr.status()
        if st == "error":
            raise SessionError("asr_error")
        if st != "ready":
            if not settings.ASR_PRELOAD:
                asr.start_background_load()
            raise SessionError("asr_loading")
        return ReadingSession(session_id=session_id, child_id=child_id, passage_id=passage_id, passage_text=text,
                              language=language, client_attempt_id=client_attempt_id or None)

    # -- live ticks --------------------------------------------------------
    async def tick_loop(self, s: ReadingSession) -> None:
        loop = asyncio.get_running_loop()
        while s.state == "streaming" and not self.closed:
            await asyncio.sleep(settings.LIVE_INTERVAL_SEC)
            if s.state != "streaming" or self.closed:
                break
            if s.tick_running:
                s.ticks_skipped += 1  # never queue up lag
                continue
            if s.buffered_sec < MIN_LIVE_AUDIO_SEC:
                continue
            s.tick_running = True
            window, start = s.window()
            fut = loop.run_in_executor(live_pool(), live_transcribe, s, window, start)
            asyncio.ensure_future(self._finish_tick(s, fut, start))

    async def _finish_tick(self, s: ReadingSession, fut: "asyncio.Future[list[dict]]", start: float) -> None:
        t0 = time.monotonic()
        try:
            words = await fut
        except Exception:  # noqa: BLE001 — a live failure never breaks the reading
            log.exception("live tick failed")
            return
        finally:
            s.tick_running = False
        s.ticks_run += 1
        if s.state != "streaming" or self.closed:
            return
        if s.apply_live_words(words, start):
            await self.send(s.aligner.message(s.buffered_sec))
        log.debug("live tick %.0f ms (%d words)", (time.monotonic() - t0) * 1000, len(words))

    # -- final -------------------------------------------------------------
    async def finish(self, s: ReadingSession, reason: str) -> None:
        s.state = "stopping"
        if self.tick_task:
            self.tick_task.cancel()
        if not await self.send({"type": "stopping", "reason": reason}):
            return
        watch = {"gone": False, "cancel": False}
        watcher = asyncio.ensure_future(self._watch_during_final(watch))
        try:
            audio = s.all_audio()
            try:
                words = await asyncio.to_thread(final_transcribe, s, audio)
            except asr.AsrNotReady as e:
                raise SessionError("asr_loading") from e
            except Exception as e:  # noqa: BLE001
                log.exception("final transcription failed")
                raise SessionError("asr_error") from e
            finally:
                del audio
                s.clear()  # privacy: audio is gone as soon as the final transcript exists
            if watch["cancel"]:
                await self.close(CLOSE_NORMAL)
                return
            if watch["gone"] or self.closed:
                log.info("client left before final; nothing saved (session %s)", s.session_id)
                return
            result = await asyncio.to_thread(finalize, s, words)
        finally:
            watcher.cancel()
        s.state = "done"
        await self.send({"type": "final", "result": result})
        await self.close(CLOSE_NORMAL)

    async def _watch_during_final(self, watch: dict) -> None:
        """Drain messages while the final pass runs: notice disconnect / cancel; ignore audio."""
        try:
            while True:
                msg = await self.ws.receive()
                if msg.get("type") == "websocket.disconnect":
                    watch["gone"] = True
                    self.closed = True
                    return
                if msg.get("text"):
                    with contextlib.suppress(SessionError):
                        if _parse_json(msg["text"]).get("type") == "cancel":
                            watch["cancel"] = True
                            return
        except (WebSocketDisconnect, RuntimeError):
            watch["gone"] = True
            self.closed = True

    # -- main loop ---------------------------------------------------------
    async def stream(self, s: ReadingSession) -> None:
        while True:
            try:
                msg = await self.receive(settings.WS_IDLE_TIMEOUT_SEC)
            except asyncio.TimeoutError:
                await self.fail("idle_timeout")
                return
            data = msg.get("bytes")
            if data is not None:
                if len(data) % 2:
                    raise SessionError("bad_message", "Audio frames must be an even number of bytes.")
                reason = s.add_audio(data)
                if reason:
                    await self.finish(s, reason)
                    return
                continue
            body = _parse_json(msg.get("text") or "")
            kind = body.get("type")
            if kind == "stop":
                await self.finish(s, "user")
                return
            if kind == "cancel":
                s.clear()
                await self.close(CLOSE_NORMAL)
                return
            raise SessionError("bad_message", f"Unknown message type {kind!r}.")

    async def run(self, q_child: Optional[int], q_passage: Optional[int]) -> None:
        await self.ws.accept()
        if not manager.try_acquire():
            await self.fail("BUSY")
            return
        try:
            s = await self.handshake(q_child, q_passage)
            self.session = s
            manager.register(s)
            live = live_available()
            if not await self.send({"type": "ready", "session_id": s.session_id,
                                    "max_audio_sec": int(settings.MAX_AUDIO_SEC), "live": live}):
                return
            if live:
                self.tick_task = asyncio.ensure_future(self.tick_loop(s))
            await self.stream(s)
        except SessionError as e:
            await self.fail(e.code, e.message_en)
        except WebSocketDisconnect:
            self.closed = True  # discard everything; nothing saved
        except Exception:  # noqa: BLE001
            log.exception("live session crashed")
            await self.fail("internal_error")
        finally:
            if self.tick_task:
                self.tick_task.cancel()
            if self.session is not None:
                self.session.state = "done"
                manager.end(self.session)
            manager.release()


def _parse_json(text: str) -> dict:
    try:
        data = json.loads(text)
    except (ValueError, TypeError) as e:
        raise SessionError("bad_message", "Invalid JSON.") from e
    if not isinstance(data, dict):
        raise SessionError("bad_message", "Messages must be JSON objects.")
    return data


def _int_or_none(v: Any) -> Optional[int]:
    if isinstance(v, bool):
        return None
    try:
        return int(v)
    except (TypeError, ValueError):
        return None


async def handle(ws: WebSocket) -> None:
    q = ws.query_params
    await _Conn(ws).run(_int_or_none(q.get("child_id")), _int_or_none(q.get("passage_id")))
