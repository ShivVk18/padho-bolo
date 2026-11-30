"""Shared fixtures for all backend tests (moved from test_api.py by LEAD, v3).

Whisper and Ollama are ALWAYS mocked; ffmpeg is real; the DB is in-memory SQLite per test.
"""
from __future__ import annotations

import os
import subprocess
import sys
import tempfile
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
REPO = BACKEND.parent
CONTRACTS = REPO / "contracts"
sys.path.insert(0, str(BACKEND))

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import SQLModel, create_engine

from app import asr, audio, db, feedback
from app.config import settings
from app.main import app


@pytest.fixture(autouse=True)
def _local_llm_only(monkeypatch):
    """Tests mock Ollama; a real LLM_API_KEY in the developer's shell must never switch providers."""
    monkeypatch.setattr(settings, "LLM_PROVIDER", "ollama")
    monkeypatch.setattr(settings, "LLM_API_KEY", None)


@pytest.fixture(scope="session")
def audio_files(tmp_path_factory):
    d = tmp_path_factory.mktemp("audio")

    def gen(name, *args):
        path = d / name
        subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-y", *args, str(path)], check=True)
        return path

    files = {
        "webm": gen("tone.webm", "-f", "lavfi", "-i", "sine=frequency=440:duration=2", "-c:a", "libopus"),
        "wav": gen("tone.wav", "-f", "lavfi", "-i", "sine=frequency=440:duration=2"),
        "long": gen("long.wav", "-f", "lavfi", "-i", "sine=frequency=300:duration=4", "-ar", "8000"),
        "empty_wav": gen("empty.wav", "-f", "lavfi", "-i", "anullsrc=r=16000:cl=mono", "-t", "0"),
    }
    garbage = d / "garbage.webm"
    garbage.write_bytes(b"this is definitely not audio" * 50)
    files["garbage"] = garbage
    return files


@pytest.fixture()
def engine(monkeypatch):
    eng = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    monkeypatch.setattr(db, "engine", eng)  # lifespan's init_db() and get_session() use this
    yield eng
    SQLModel.metadata.drop_all(eng)


@pytest.fixture()
def fake_asr(monkeypatch):
    """Whisper 'ready' with a scripted transcript; records the wav paths it was given."""
    state = {"words": [], "calls": [], "exc": None}

    def transcribe(wav_path, language="hi", expected_text=None, mode="final"):
        assert os.path.exists(wav_path), "wav must exist while transcribing"
        state["calls"].append(wav_path)
        if state["exc"]:
            raise state["exc"]
        return list(state["words"])

    monkeypatch.setattr(asr, "transcribe", transcribe)
    asr._reset_for_tests(model=object(), status_value="ready")
    yield state
    asr._reset_for_tests()


@pytest.fixture()
def tmpdirs(monkeypatch):
    """Record every temp dir app.audio creates."""
    made: list[str] = []
    real = tempfile.mkdtemp

    def mkdtemp(*a, **kw):
        p = real(*a, **kw)
        made.append(p)
        return p

    monkeypatch.setattr(audio.tempfile, "mkdtemp", mkdtemp)
    return made


@pytest.fixture()
def client(engine, fake_asr, monkeypatch):
    monkeypatch.setattr(settings, "ASR_PRELOAD", False)
    monkeypatch.setattr(settings, "LLM_ENABLED", False)
    monkeypatch.setattr(feedback, "_transport", None)
    feedback.reset_cache()
    from app import auth as auth_logic

    auth_logic.reset_failures()
    with TestClient(app, raise_server_exceptions=False) as c:  # runs lifespan → init_db + seed
        # v4 accounts: every test client is a logged-in parent (tests that need no auth use `anon`).
        r = c.post("/api/auth/register", json={"name": "माँ", "login": "parent@example.org", "password": "test-pass-123"})
        assert r.status_code == 201, r.text
        c.headers["Authorization"] = f"Bearer {r.json()['token']}"
        c.token = r.json()["token"]  # type: ignore[attr-defined]  # for WebSocket start messages
        yield c
    feedback.reset_cache()
