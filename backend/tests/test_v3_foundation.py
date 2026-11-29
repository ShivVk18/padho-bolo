"""v3 foundation (LEAD): health shape, GET by id, attempt detail, idempotency, offline import, ASR mock, migration."""
from __future__ import annotations

import shutil

import pytest
from sqlalchemy import inspect, text
from sqlmodel import Session, create_engine, select

from app import asr, db
from app.config import settings
from app.models import Attempt, Passage
from app.scoring import tokenise
from tests.helpers import assess, make_child, words_for

REAL_TRANSCRIBE = asr.transcribe  # captured before fake_asr patches the attribute

pytestmark = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg not installed")


def test_get_child_and_passage_by_id(client):
    child = make_child(client)
    assert client.get(f"/api/children/{child['id']}").json() == child
    assert client.get("/api/children/999").json()["error"]["code"] == "child_not_found"
    p = client.get(f"/api/passages/next?child_id={child['id']}").json()
    assert client.get(f"/api/passages/{p['id']}").json() == p
    assert p["level"] in (1, 2, 3, 4, 5)
    assert client.get("/api/passages/99999").status_code == 404


def test_attempt_detail_refresh_safe(client, fake_asr, audio_files):
    child = make_child(client)
    p = client.get(f"/api/passages/next?child_id={child['id']}").json()
    fake_asr["words"] = words_for(p["text"], wrong={1: "xyz"})
    res = assess(client, child["id"], p["id"], audio_files["wav"], "audio/wav").json()
    detail = client.get(f"/api/attempts/{res['attempt_id']}").json()
    assert detail["passage_text"] == p["text"] and detail["grade"] == child["grade"]
    for k, v in res.items():
        assert detail[k] == v, k
    assert client.get("/api/attempts/424242").json()["error"]["code"] == "attempt_not_found"


def test_assess_idempotent_on_client_attempt_id(client, fake_asr, audio_files):
    child = make_child(client)
    p = client.get(f"/api/passages/next?child_id={child['id']}").json()
    fake_asr["words"] = words_for(p["text"])
    data = {"child_id": str(child["id"]), "passage_id": str(p["id"]), "client_attempt_id": "abc-1"}
    with open(audio_files["wav"], "rb") as fh:
        r1 = client.post("/api/assess", data=data, files={"audio": ("a.wav", fh, "audio/wav")}).json()
    with open(audio_files["wav"], "rb") as fh:
        r2 = client.post("/api/assess", data=data, files={"audio": ("a.wav", fh, "audio/wav")}).json()
    assert r1 == r2 and r1["client_attempt_id"] == "abc-1"
    assert len(fake_asr["calls"]) == 1  # no second transcription


def test_import_rescores_and_is_idempotent(client, engine):
    child = make_child(client)
    text_ = "यह एक नई कहानी है जो फ़ोन पर पढ़ी गई"
    recognised = words_for(text_, wrong={2: "गलत"})
    body = {"client_attempt_id": "off-1", "child_id": child["id"], "passage_id": 100001, "passage_text": text_,
            "language": "hi", "grade": 2, "recognised": recognised, "duration_sec": 6.0,
            "started_at": "2026-11-28T10:00:00Z"}
    r = client.post("/api/attempts/import", json=body)
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["source"] == "imported" and out["correct"] == len(tokenise(text_)) - 1
    assert out["started_at"].startswith("2026-11-28T10:00:00")
    again = client.post("/api/attempts/import", json=body).json()
    assert again["attempt_id"] == out["attempt_id"]
    with Session(engine) as s:
        assert len(s.exec(select(Attempt)).all()) == 1
        p = s.get(Passage, out["passage_id"])
        assert p.source == "imported" and p.text == text_


def test_mock_words_modes():
    t = "एक दो तीन चार पाँच छह सात"
    final = asr.mock_words(t, 10, "final", "hi")
    assert [w["word"] for w in final] == ["एक", "दो", "तीन", "चार", "कमल", "छह", "सात"]
    assert len(asr.mock_words(t, 1.0, "live", "hi")) == 3  # ceil(1.0 * 2.5)
    assert asr.mock_words("बादल", 1, "word")[0]["word"] == "बादल"


def test_asr_mock_end_to_end(client, monkeypatch, audio_files):
    monkeypatch.setattr(settings, "ASR_MOCK", True)
    monkeypatch.setattr(asr, "transcribe", REAL_TRANSCRIBE)
    h = client.get("/api/health").json()
    assert h["asr_mock"] is True and h["whisper"] == "ready" and h["whisper_model"] == "mock"
    child = make_child(client)
    p = client.get(f"/api/passages/next?child_id={child['id']}").json()
    r = assess(client, child["id"], p["id"], audio_files["wav"], "audio/wav").json()
    n = len(tokenise(p["text"]))
    assert r["total"] == n and r["correct"] == n - len(range(4, n, 6))


def test_migration_adds_v3_columns(tmp_path):
    url = f"sqlite:///{tmp_path/'old.db'}"
    eng = create_engine(url)
    with eng.begin() as c:  # a minimal v2 schema
        c.execute(text("CREATE TABLE child (id INTEGER PRIMARY KEY, name VARCHAR, grade INTEGER, avatar VARCHAR, "
                       "reading_language VARCHAR NOT NULL DEFAULT 'hi', created_at DATETIME)"))
        c.execute(text("CREATE TABLE passage (id INTEGER PRIMARY KEY, grade INTEGER, language VARCHAR NOT NULL DEFAULT 'hi', "
                       "text VARCHAR, source VARCHAR, created_at DATETIME)"))
        c.execute(text("CREATE TABLE attempt (id INTEGER PRIMARY KEY, child_id INTEGER, passage_id INTEGER, "
                       "started_at DATETIME, language VARCHAR NOT NULL DEFAULT 'hi', duration_sec FLOAT, transcript VARCHAR, "
                       "word_results JSON NOT NULL, insertions INTEGER, correct INTEGER, total INTEGER, cwpm INTEGER, "
                       "accuracy FLOAT, long_pauses JSON NOT NULL, band VARCHAR, feedback_text VARCHAR, feedback_source VARCHAR)"))
        c.execute(text("INSERT INTO child (id, name, grade, avatar, created_at) VALUES (1, 'a', 2, 'lion', '2026-01-01')"))
        c.execute(text("INSERT INTO passage (id, grade, text, source, created_at) VALUES (1, 2, 'x', 'seed', '2026-01-01')"))
        c.execute(text("INSERT INTO attempt (id, child_id, passage_id, started_at, duration_sec, transcript, word_results, "
                       "insertions, correct, total, cwpm, accuracy, long_pauses, band, feedback_text, feedback_source) "
                       "VALUES (1, 1, 1, '2026-01-01', 1, '', '[]', 0, 0, 1, 0, 0, '[]', 'red', '', 'template')"))
    db.init_db(eng)
    cols = {c["name"] for c in inspect(eng).get_columns("attempt")}
    assert {"client_attempt_id", "level", "source", "feedback_text_en", "difficult_words", "level_change"} <= cols
    assert "childlevel" in inspect(eng).get_table_names() and "practicestat" in inspect(eng).get_table_names()
    with Session(eng) as s:
        a = s.get(Attempt, 1)
        assert a.level == 1 and a.source == "upload" and a.difficult_words == []


def test_live_model_per_language(monkeypatch):
    monkeypatch.setattr(settings, "WHISPER_MODEL", "small")
    monkeypatch.setattr(settings, "LIVE_WHISPER_MODEL", "base")
    monkeypatch.setattr(settings, "LIVE_WHISPER_MODEL_HI", "small")
    assert asr.live_model_name("hi") == "small" and asr.live_model_name("en") == "base"
    main = object()
    asr._reset_for_tests(model=main, status_value="ready")
    assert asr.get_live_model_if_ready("hi") is main  # Hindi reuses the main instance
    assert asr.get_live_model_if_ready("en") is None  # base not loaded yet
    monkeypatch.setattr(settings, "LIVE_WHISPER_MODEL_HI", "")
    assert asr.live_model_name("hi") == "base"
    asr._reset_for_tests()
