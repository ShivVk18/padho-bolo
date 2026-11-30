"""v4 server TTS: provider order, caching, fallback, endpoint."""
from __future__ import annotations

import io
import wave

from app import tts
from app.config import settings


def _wav(sec=0.2) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1), w.setsampwidth(2), w.setframerate(16000)
        w.writeframes(b"\x00\x00" * int(16000 * sec))
    return buf.getvalue()


def test_provider_order_and_cache(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "TTS_CACHE_DIR", str(tmp_path))
    monkeypatch.setattr(settings, "TTS_PROVIDER", "auto")
    calls = []
    monkeypatch.setattr(tts, "_piper", lambda text, lang: calls.append(("piper", text)) or _wav())
    monkeypatch.setattr(tts, "_piper_installed", lambda: True)
    monkeypatch.setattr(settings, "SARVAM_API_KEY", None)
    assert tts.provider() == "piper"
    a, p = tts.synthesize("नमस्ते", "hi")
    b, _ = tts.synthesize("नमस्ते", "hi")
    assert p == "piper" and a == b and len(calls) == 1  # second time from the disk cache

    # with a key, Sarvam is tried first; if it fails, the local voice still speaks
    monkeypatch.setattr(settings, "SARVAM_API_KEY", "k")

    def boom(text, lang):
        raise RuntimeError("no credits")

    monkeypatch.setattr(tts, "_sarvam", boom)
    _, p = tts.synthesize("नई बात", "hi")
    assert p == "piper"


def test_endpoint(client, monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "TTS_CACHE_DIR", str(tmp_path))
    monkeypatch.setattr(tts, "_piper", lambda text, lang: _wav())
    monkeypatch.setattr(tts, "_piper_installed", lambda: True)
    monkeypatch.setattr(settings, "SARVAM_API_KEY", None)
    r = client.get("/api/tts", params={"text": "नमस्ते", "lang": "hi"}, headers={"Authorization": ""})
    assert r.status_code == 200 and r.headers["content-type"] == "audio/wav" and r.headers["x-tts-provider"] == "piper"
    monkeypatch.setattr(settings, "TTS_PROVIDER", "none")
    assert client.get("/api/tts", params={"text": "x"}).json()["error"]["code"] == "tts_unavailable"
