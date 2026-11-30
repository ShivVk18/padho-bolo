"""Server text-to-speech for the app's spoken messages (v4). Providers, in order:

1. ``sarvam`` — Sarvam AI Bulbul (Indian voices, optional; only when ``SARVAM_API_KEY`` is set).
2. ``piper``  — open-source Piper, runs locally with NO key. Hindi: ``hi_IN-priyamvada-medium`` (female;
   dataset CC BY-NC-SA 4.0 → non-commercial use). Voices download once from Hugging Face into ``TTS_DIR``.
3. none       — the endpoint answers 503 and the app falls back to the browser's own voice.

Only UI text is synthesised (never a child's audio). Results are cached on disk by a hash of
(provider, voice, language, text), so each sentence is generated once.
"""
from __future__ import annotations

import base64
import hashlib
import io
import logging
import threading
import urllib.request
import wave
from pathlib import Path
from typing import Any, Optional

import httpx

from app.config import settings

log = logging.getLogger("padho.tts")
MAX_CHARS = 600
_VOICE_URL = "https://huggingface.co/rhasspy/piper-voices/resolve/main/{lang}/{code}/{name}/{quality}/{file}"
_voices: dict[str, Any] = {}
_lock = threading.Lock()


class TtsUnavailable(Exception):
    pass


def provider() -> str:
    """The provider that will be tried first: sarvam (key set) / piper / none."""
    p = settings.TTS_PROVIDER
    if p == "auto":
        if settings.SARVAM_API_KEY:
            return "sarvam"
        return "piper" if _piper_installed() else "none"
    return p


def _piper_installed() -> bool:
    try:
        import piper  # noqa: F401

        return True
    except ImportError:
        return False


# ---- Piper (local, open source) ------------------------------------------------------------------


def _voice_files(voice: str) -> tuple[Path, Path]:
    d = Path(settings.TTS_DIR)
    return d / f"{voice}.onnx", d / f"{voice}.onnx.json"


def _download_voice(voice: str) -> None:
    # e.g. hi_IN-priyamvada-medium → hi / hi_IN / priyamvada / medium
    code, name, quality = voice.split("-", 2)
    lang = code.split("_")[0]
    onnx, cfg = _voice_files(voice)
    onnx.parent.mkdir(parents=True, exist_ok=True)
    for path in (onnx, cfg):
        if path.exists() and path.stat().st_size > 0:
            continue
        url = _VOICE_URL.format(lang=lang, code=code, name=name, quality=quality, file=path.name)
        log.info("Downloading Piper voice file %s", url)
        tmp = path.with_suffix(path.suffix + ".part")
        urllib.request.urlretrieve(url, tmp)  # noqa: S310 — fixed https host
        tmp.replace(path)


def _piper_voice(voice: str) -> Any:
    with _lock:
        if voice not in _voices:
            from piper import PiperVoice

            _download_voice(voice)
            onnx, _cfg = _voice_files(voice)
            _voices[voice] = PiperVoice.load(str(onnx))
        return _voices[voice]


def _piper(text: str, language: str) -> bytes:
    voice = settings.TTS_VOICE_HI if language == "hi" else settings.TTS_VOICE_EN
    v = _piper_voice(voice)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        v.synthesize_wav(text, w)
    return buf.getvalue()


# ---- Sarvam (optional, API key) --------------------------------------------------------------------


def _sarvam(text: str, language: str) -> bytes:
    r = httpx.post(
        "https://api.sarvam.ai/text-to-speech",
        headers={"api-subscription-key": settings.SARVAM_API_KEY or ""},
        json={
            "text": text,
            "target_language_code": "hi-IN" if language == "hi" else "en-IN",
            "speaker": settings.SARVAM_SPEAKER,
            "model": settings.SARVAM_MODEL,
        },
        timeout=20,
    )
    r.raise_for_status()
    audios = r.json().get("audios") or []
    if not audios:
        raise TtsUnavailable("sarvam returned no audio")
    return base64.b64decode(audios[0])


# ---- public -------------------------------------------------------------------------------------------


def _cache_path(kind: str, voice: str, language: str, text: str) -> Path:
    h = hashlib.sha256(f"{kind}|{voice}|{language}|{text}".encode()).hexdigest()[:32]
    return Path(settings.TTS_CACHE_DIR) / f"{h}.wav"


def synthesize(text: str, language: str = "hi") -> tuple[bytes, str]:
    """WAV bytes for ``text`` and the provider that made them. Raises TtsUnavailable."""
    text = " ".join(text.split())[:MAX_CHARS]
    if not text:
        raise TtsUnavailable("empty text")
    language = "en" if language == "en" else "hi"
    order = [provider()]
    if order[0] == "sarvam" and _piper_installed():
        order.append("piper")  # the key may be out of credits — fall back to the local voice
    for kind in order:
        if kind == "none":
            break
        voice = (settings.SARVAM_SPEAKER if kind == "sarvam"
                 else settings.TTS_VOICE_HI if language == "hi" else settings.TTS_VOICE_EN)
        path = _cache_path(kind, voice, language, text)
        if path.exists():
            return path.read_bytes(), kind
        try:
            audio = _sarvam(text, language) if kind == "sarvam" else _piper(text, language)
        except Exception as e:  # noqa: BLE001 — try the next provider
            log.warning("TTS provider %s failed: %s", kind, e)
            continue
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(audio)
        return audio, kind
    raise TtsUnavailable("no TTS provider available")


def status() -> str:
    return provider()


def _reset_for_tests() -> None:
    _voices.clear()
