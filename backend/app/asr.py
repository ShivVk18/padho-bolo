"""Speech recognition with faster-whisper (Agent 2).

A lazy, thread-safe singleton WhisperModel. ``start_background_load()`` is called
at startup (unless ASR_PRELOAD=False); ``status()`` feeds /api/health.
"""
from __future__ import annotations

import logging
import threading
from typing import Any, Literal

from app.config import settings

log = logging.getLogger("padho.asr")

Status = Literal["ready", "loading", "error"]

_model: Any = None
_status: Status = "loading"
_error: str | None = None
_lock = threading.Lock()
_thread: threading.Thread | None = None


class AsrNotReady(Exception):
    pass


def status() -> Status:
    return _status


def last_error() -> str | None:
    return _error


def _load() -> Any:
    from faster_whisper import WhisperModel  # heavy import; keep lazy

    log.info("Loading Whisper model %r (device=%s, compute=%s)",
             settings.WHISPER_MODEL, settings.WHISPER_DEVICE, settings.WHISPER_COMPUTE)
    return WhisperModel(
        settings.WHISPER_MODEL,
        device=settings.WHISPER_DEVICE,
        compute_type=settings.WHISPER_COMPUTE,
        download_root=settings.WHISPER_DOWNLOAD_ROOT,
    )


def get_model() -> Any:
    """Return the loaded model, loading it synchronously if needed."""
    global _model, _status, _error
    if _model is not None:
        return _model
    with _lock:
        if _model is None:
            _status = "loading"
            try:
                _model = _load()
            except Exception as e:  # noqa: BLE001
                _status, _error = "error", f"{type(e).__name__}: {e}"
                log.exception("Whisper failed to load")
                raise
            _status, _error = "ready", None
            log.info("Whisper model ready")
    return _model


def start_background_load() -> None:
    global _thread
    if _model is not None or (_thread is not None and _thread.is_alive()):
        return

    def run():
        try:
            get_model()
        except Exception:  # noqa: BLE001 — status already set to "error"
            pass

    _thread = threading.Thread(target=run, name="whisper-loader", daemon=True)
    _thread.start()


SUPPORTED_LANGUAGES = ("hi", "en")


def transcribe(wav_path: str, language: str = "hi") -> list[dict]:
    """Transcribe a 16 kHz mono WAV in the passage's language ("hi" | "en").

    Blocking — call via asyncio.to_thread / run_in_threadpool.

    Returns [{"word", "start", "end", "prob"}] in time order, words stripped.
    """
    if _model is None:
        if _status == "error":
            raise AsrNotReady("Whisper failed to load")
        raise AsrNotReady("Whisper is still loading")
    model = _model
    if language not in SUPPORTED_LANGUAGES:
        language = "hi"
    # IMPORTANT: do NOT pass the passage text as initial_prompt or hotwords.
    # That biases Whisper toward the correct reading and inflates children's scores.
    segments, _info = model.transcribe(
        wav_path,
        language=language,  # fixed per passage; never auto-detect (a child's accent must not switch languages)
        task="transcribe",
        word_timestamps=True,
        vad_filter=True,
        beam_size=5,
        temperature=0,
        condition_on_previous_text=False,
    )
    words: list[dict] = []
    for seg in segments:  # generator: decoding happens while iterating
        for w in seg.words or []:
            text = (w.word or "").strip()
            if not text:
                continue
            words.append({
                "word": text,
                "start": round(float(w.start), 3),
                "end": round(float(w.end), 3),
                "prob": round(float(w.probability), 4) if w.probability is not None else None,
            })
    if language == "hi":
        _warn_if_not_devanagari(words)
    return words


def _warn_if_not_devanagari(words: list[dict]) -> None:
    """Multilingual Whisper sometimes writes Hindi speech in Urdu (Perso-Arabic) script.

    Scoring compares against Devanagari, so such words count as wrong. We do not
    transliterate (it would be guesswork); we log loudly so operators switch to a
    larger or Hindi-tuned model (WHISPER_MODEL=small / IndicWhisper CTranslate2 dir).
    """
    arabic = sum(1 for w in words if any("\u0600" <= ch <= "\u06FF" for ch in w["word"]))
    if words and arabic / len(words) > 0.3:
        log.warning("Whisper returned %d/%d words in Perso-Arabic script (model %r). "
                    "Use WHISPER_MODEL=small or a Hindi-tuned checkpoint for Devanagari output.",
                    arabic, len(words), settings.WHISPER_MODEL)


def _reset_for_tests(model: Any = None, status_value: Status = "loading") -> None:
    """Test helper: install a fake model (or clear it) and set the status."""
    global _model, _status, _error
    _model, _status, _error = model, status_value, None
