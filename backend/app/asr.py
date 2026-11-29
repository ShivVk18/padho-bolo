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
    if settings.ASR_MOCK:
        return "ready"
    return _status


# Live (fast) model status for /api/health. Agent 2 (app.live) owns loading the live model
# and updates this via set_live_status(); "disabled" when LIVE_ENABLED is false.
_live_status: str = "loading"


def live_status() -> str:
    if not settings.LIVE_ENABLED:
        return "disabled"
    if settings.ASR_MOCK:
        return "ready"
    return _live_status


def set_live_status(value: str) -> None:
    global _live_status
    _live_status = value


# ---------------------------------------------------------------------------
# ASR_MOCK (CI / E2E only) — contracts/api.md "ASR mock"
# ---------------------------------------------------------------------------

MOCK_WORD_GAP_SEC = 0.4
MOCK_LIVE_WORDS_PER_SEC = 2.5
_MOCK_WRONG = {"hi": "कमल", "en": "apple"}


def mock_words(expected_text: str | None, duration_sec: float, mode: str = "final",
               language: str = "hi") -> list[dict]:
    """Scripted 'recognition' of ``expected_text`` (never used with real Whisper).

    final: every token, 0.4 s apart from 0.3 s; index % 6 == 4 replaced by a wrong word.
    live:  first ceil(duration_sec * 2.5) tokens of the final sequence.
    word:  the expected text exactly (practice is always correct in the mock).
    """
    import math

    from app.scoring import tokenise

    tokens = tokenise(expected_text or "")
    if mode == "word":
        tokens = tokens[:1] if tokens else []
        return [{"word": t, "start": 0.2, "end": 0.8, "prob": 0.99} for t in tokens]
    wrong = _MOCK_WRONG.get(language, _MOCK_WRONG["hi"])
    out: list[dict] = []
    for i, t in enumerate(tokens):
        start = round(0.3 + i * MOCK_WORD_GAP_SEC, 3)
        out.append({"word": wrong if i % 6 == 4 else t, "start": start,
                    "end": round(start + MOCK_WORD_GAP_SEC * 0.8, 3), "prob": 0.95})
    if mode == "live":
        out = out[: max(0, math.ceil(duration_sec * MOCK_LIVE_WORDS_PER_SEC))]
    return out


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
    if settings.ASR_MOCK:
        log.warning("ASR_MOCK is ON: transcripts are scripted (CI/E2E only)")
        return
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


def transcribe(wav_path: str, language: str = "hi", expected_text: str | None = None,
               mode: str = "final") -> list[dict]:
    """Transcribe a 16 kHz mono WAV in the passage's language ("hi" | "en").

    Blocking — call via asyncio.to_thread / run_in_threadpool.

    ``expected_text`` / ``mode`` are used ONLY by ASR_MOCK; they are never given to Whisper.
    Returns [{"word", "start", "end", "prob"}] in time order, words stripped.
    """
    if settings.ASR_MOCK:
        from app.audio import wav_duration_sec

        return mock_words(expected_text, wav_duration_sec(wav_path), mode, language)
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


# ---------------------------------------------------------------------------
# v3 (Agent 2): in-memory (numpy) transcription + the fast LIVE model
# ---------------------------------------------------------------------------

def _words_from_segments(segments) -> list[dict]:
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
    return words


def transcribe_array(audio, language: str = "hi", *, live: bool = False) -> list[dict]:
    """Transcribe float32 mono 16 kHz samples (numpy array in [-1, 1]); nothing touches disk.

    live=False: the main WHISPER_MODEL with exactly the POST /api/assess settings (beam_size=5).
    live=True:  the live model for the language (live_model_name), beam_size=1 (highlighting only, never a score).
    Never passes initial_prompt / hotwords. Blocking: run in a thread.
    Raises AsrNotReady if the requested model is not loaded. (ASR_MOCK callers use mock_words.)
    """
    model = get_live_model_if_ready(language) if live else _model
    if model is None:
        if live:
            raise AsrNotReady("Live Whisper is not ready")
        if _status == "error":
            raise AsrNotReady("Whisper failed to load")
        raise AsrNotReady("Whisper is still loading")
    if language not in SUPPORTED_LANGUAGES:
        language = "hi"
    if getattr(audio, "size", 0) == 0:
        return []
    segments, _info = model.transcribe(
        audio,
        language=language,
        task="transcribe",
        word_timestamps=True,
        vad_filter=True,
        beam_size=1 if live else 5,
        temperature=0,
        condition_on_previous_text=False,
    )
    words = _words_from_segments(segments)
    if language == "hi" and not live:
        _warn_if_not_devanagari(words)
    return words


_live_models: dict[str, Any] = {}  # model name -> loaded WhisperModel (only names that differ from main)
_live_override: Any = None  # tests: one fake live model for every language
_live_lock = threading.Lock()
_live_thread: threading.Thread | None = None


def live_model_name(language: str = "hi") -> str:
    """Live model per reading language. Hindi defaults to LIVE_WHISPER_MODEL_HI ("small"):
    "base" writes Hindi speech in Latin/Urdu script, which can't be aligned to Devanagari."""
    if language == "hi" and settings.LIVE_WHISPER_MODEL_HI:
        return settings.LIVE_WHISPER_MODEL_HI
    return settings.LIVE_WHISPER_MODEL


def _is_main(name: str) -> bool:
    return name == settings.WHISPER_MODEL and settings.WHISPER_COMPUTE == "int8"


def get_live_model_if_ready(language: str = "hi") -> Any:
    """The live model for ``language``, or None. Reuses the main model instance when the names match."""
    if _live_override is not None:
        return _live_override
    name = live_model_name(language)
    if _is_main(name):
        return _model
    return _live_models.get(name)


def load_live_model() -> None:
    """Load every distinct live model (int8 on WHISPER_DEVICE) synchronously. Updates live_status."""
    names = sorted({live_model_name(lang) for lang in SUPPORTED_LANGUAGES})
    with _live_lock:
        set_live_status("loading")
        try:
            for name in names:
                if _is_main(name):
                    get_model()
                    continue
                if name not in _live_models:
                    from faster_whisper import WhisperModel

                    log.info("Loading live Whisper model %r (int8)", name)
                    _live_models[name] = WhisperModel(
                        name,
                        device=settings.WHISPER_DEVICE,
                        compute_type="int8",
                        download_root=settings.WHISPER_DOWNLOAD_ROOT,
                    )
        except Exception:  # noqa: BLE001
            set_live_status("error")
            log.exception("Live Whisper failed to load (live highlighting off; final scoring unaffected)")
            raise
        set_live_status("ready")
        log.info("Live Whisper model(s) ready: %s", ", ".join(names))


def start_live_background_load() -> None:
    """Called from the app lifespan. No-op with ASR_MOCK or LIVE_ENABLED=False."""
    global _live_thread
    if settings.ASR_MOCK or not settings.LIVE_ENABLED:
        return
    if _live_thread is not None and _live_thread.is_alive():
        return

    def run():
        try:
            load_live_model()
        except Exception:  # noqa: BLE001 — status already "error"
            pass

    _live_thread = threading.Thread(target=run, name="whisper-live-loader", daemon=True)
    _live_thread.start()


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


def _reset_for_tests(model: Any = None, status_value: Status = "loading", live_model: Any = None) -> None:
    """Test helper: install a fake model (or clear it) and set the status."""
    global _model, _status, _error, _live_override
    _model, _status, _error = model, status_value, None
    _live_override = live_model
    _live_models.clear()
