"""HTTP API tests (Agent 2). Whisper and Ollama are ALWAYS mocked; ffmpeg is real.

The database is an in-memory SQLite engine per test (never ./data/padho.db).
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import tempfile
from datetime import timedelta

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine, select

from app import asr, audio, db, feedback
from app.config import settings
from app.main import app
from app.models import Attempt, Child, WordStat
from app.scoring import tokenise

pytestmark = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg not installed")

ERROR_KEYS = {"code", "message_hi", "message_en"}


# ---------------------------------------------------------------------------
# fixtures
# ---------------------------------------------------------------------------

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

    def transcribe(wav_path):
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
    with TestClient(app, raise_server_exceptions=False) as c:  # runs lifespan → init_db + seed
        yield c
    feedback.reset_cache()


def make_child(client, name="रिया", grade=2, avatar="lion") -> dict:
    r = client.post("/api/children", json={"name": name, "grade": grade, "avatar": avatar})
    assert r.status_code == 201, r.text
    return r.json()


def words_for(text: str, drop: set[int] = frozenset(), wrong: dict[int, str] | None = None,
              step: float = 0.5, prob: float = 0.95) -> list[dict]:
    """A scripted Whisper transcript of `text` (one word every `step` seconds)."""
    wrong = wrong or {}
    out, t = [], 0.3
    for i, tok in enumerate(tokenise(text)):
        if i in drop:
            continue
        out.append({"word": wrong.get(i, tok), "start": round(t, 3), "end": round(t + step * 0.8, 3), "prob": prob})
        t += step
    return out


def assess(client, child_id, passage_id, path, mime="audio/webm"):
    with open(path, "rb") as fh:
        return client.post("/api/assess", data={"child_id": str(child_id), "passage_id": str(passage_id)},
                           files={"audio": (os.path.basename(path), fh, mime)})


def assert_error(r, status, code):
    assert r.status_code == status, r.text
    body = r.json()
    assert set(body) == {"error"} and set(body["error"]) == ERROR_KEYS, body
    assert body["error"]["code"] == code
    assert body["error"]["message_hi"] and body["error"]["message_en"]


# ---------------------------------------------------------------------------
# health / errors
# ---------------------------------------------------------------------------

def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json() == {"whisper": "ready", "llm": "unavailable", "version": settings.VERSION}


def test_health_loading(client):
    asr._reset_for_tests(status_value="loading")
    assert client.get("/api/health").json()["whisper"] == "loading"


def test_error_formats(client):
    assert_error(client.get("/api/nope"), 404, "not_found")
    assert_error(client.delete("/api/children/999"), 404, "child_not_found")
    assert_error(client.post("/api/children", json={"name": "", "grade": 2, "avatar": "x"}), 422, "invalid_request")
    assert_error(client.post("/api/children", json={"name": "a", "grade": 5, "avatar": "x"}), 422, "invalid_request")
    assert_error(client.post("/api/children", json={"name": "   ", "grade": 1, "avatar": "x"}), 422, "invalid_request")
    assert_error(client.get("/api/passages/next"), 422, "invalid_request")
    assert_error(client.get("/api/passages/next?child_id=abc"), 422, "invalid_request")
    assert_error(client.post("/api/assess", data={"child_id": "1"}), 422, "invalid_request")


def test_unhandled_error_is_500_contract(client, monkeypatch):
    def boom(_session):
        raise RuntimeError("kaboom")

    monkeypatch.setattr(db, "list_children", boom)
    assert_error(client.get("/api/children"), 500, "internal_error")


# ---------------------------------------------------------------------------
# children
# ---------------------------------------------------------------------------

def test_children_crud_and_cascade(client, engine, fake_asr, audio_files):
    a = make_child(client, name="  रिया  ", grade=2)
    b = make_child(client, name="Aman", grade=1, avatar="elephant")
    assert a["name"] == "रिया" and a["grade"] == 2 and a["avatar"] == "lion"
    assert a["created_at"].endswith("Z") and "T" in a["created_at"]
    assert set(a) == {"id", "name", "grade", "avatar", "created_at"}

    listed = client.get("/api/children").json()
    assert [c["id"] for c in listed] == [a["id"], b["id"]]

    # give `a` an attempt with word stats, then delete
    p = client.get(f"/api/passages/next?child_id={a['id']}").json()
    fake_asr["words"] = words_for(p["text"], drop={0})
    assert assess(client, a["id"], p["id"], audio_files["webm"]).status_code == 200
    with Session(engine) as s:
        assert s.exec(select(Attempt).where(Attempt.child_id == a["id"])).all()
        assert s.exec(select(WordStat).where(WordStat.child_id == a["id"])).all()

    r = client.delete(f"/api/children/{a['id']}")
    assert r.status_code == 200 and r.json() == {"deleted": True}
    assert [c["id"] for c in client.get("/api/children").json()] == [b["id"]]
    with Session(engine) as s:
        assert s.get(Child, a["id"]) is None
        assert not s.exec(select(Attempt).where(Attempt.child_id == a["id"])).all()
        assert not s.exec(select(WordStat).where(WordStat.child_id == a["id"])).all()
    assert_error(client.delete(f"/api/children/{a['id']}"), 404, "child_not_found")
    assert_error(client.get(f"/api/children/{a['id']}/progress"), 404, "child_not_found")
    assert_error(client.get(f"/api/passages/next?child_id={a['id']}"), 404, "child_not_found")


# ---------------------------------------------------------------------------
# passages
# ---------------------------------------------------------------------------

def test_passages_rotation_never_repeats_last(client, engine, fake_asr, audio_files):
    child = make_child(client, grade=3)
    with Session(engine) as s:
        seed_ids = sorted(p.id for p in db.list_passages(s, 3, source="seed"))
    assert len(seed_ids) >= 2

    seen = []
    for _ in range(len(seed_ids) + 1):
        p = client.get(f"/api/passages/next?child_id={child['id']}").json()
        assert set(p) == {"id", "grade", "text", "source"}
        assert p["grade"] == 3 and p["source"] == "seed"
        if seen:
            assert p["id"] != seen[-1]
        # same answer until the child actually reads it
        assert client.get(f"/api/passages/next?child_id={child['id']}").json()["id"] == p["id"]
        seen.append(p["id"])
        fake_asr["words"] = words_for(p["text"])
        assert assess(client, child["id"], p["id"], audio_files["wav"], "audio/wav").status_code == 200
    assert seen == seed_ids + [seed_ids[0]]  # round-robin by id, wrapping


def test_passages_generated_story(client, engine, fake_asr, audio_files, monkeypatch):
    from app import passages as passage_logic

    child = make_child(client, grade=1)
    p = client.get(f"/api/passages/next?child_id={child['id']}").json()
    toks = tokenise(p["text"])
    # child misses 3 words → 3 difficult words recorded
    fake_asr["words"] = words_for(p["text"], drop={1, 3, 5})
    assert assess(client, child["id"], p["id"], audio_files["wav"], "audio/wav").status_code == 200
    targets = [toks[1], toks[3], toks[5]]

    story_words = (targets + ["सुबह", "सूरज", "निकला", "चिड़िया", "गाना", "गाती", "है", "बच्चे",
                              "खेलते", "हैं", "माँ", "खाना", "बनाती", "है", "सब", "खुश", "हैं",
                              "दादी", "कहानी", "सुनाती", "है", "आज", "अच्छा", "दिन", "है"])[:26]
    story = " ".join(story_words[:13]) + "। " + " ".join(story_words[13:]) + "।"
    replies = {"story": story}

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/tags":
            return httpx.Response(200, json={"models": [{"name": settings.OLLAMA_MODEL}]})
        return httpx.Response(200, json={"response": replies["story"]})

    monkeypatch.setattr(settings, "LLM_ENABLED", True)
    monkeypatch.setattr(feedback, "_transport", httpx.MockTransport(handler))
    feedback.reset_cache()

    g = client.get(f"/api/passages/next?child_id={child['id']}").json()
    assert g["source"] == "generated" and g["grade"] == 1
    assert passage_logic.validate_story(g["text"], 1, targets)

    # invalid stories (English / too short / unsafe word) → seed rotation, nothing saved
    for bad in ["Once upon a time there was a cat.", "राम घर गया।",
                story.replace("सूरज", "बंदूक")]:
        replies["story"] = bad
        r = client.get(f"/api/passages/next?child_id={child['id']}").json()
        assert r["source"] == "seed" and r["id"] != p["id"]
    with Session(engine) as s:
        assert len(db.list_passages(s, 1, source="generated")) == 1


# ---------------------------------------------------------------------------
# assess
# ---------------------------------------------------------------------------

def test_assess_end_to_end(client, fake_asr, audio_files, tmpdirs):
    child = make_child(client)
    p = client.get(f"/api/passages/next?child_id={child['id']}").json()
    toks = tokenise(p["text"])
    fake_asr["words"] = words_for(p["text"], drop={2}, wrong={4: "xyz"})

    r = assess(client, child["id"], p["id"], audio_files["webm"])
    assert r.status_code == 200, r.text
    body = r.json()
    assert set(body) == {"attempt_id", "transcript", "word_results", "insertions", "correct", "total", "cwpm",
                         "accuracy", "duration_sec", "long_pauses", "difficult_words", "band",
                         "change_vs_last", "feedback_text_hi", "feedback_source"}
    assert body["total"] == len(toks) and body["correct"] == len(toks) - 2
    assert body["transcript"] == " ".join(w["word"] for w in fake_asr["words"])
    wr = body["word_results"]
    assert len(wr) == len(toks)
    assert wr[2] == {"word": toks[2], "status": "skipped"}  # heard omitted, not null
    assert wr[4]["status"] == "wrong" and wr[4]["heard"] == "xyz"
    assert wr[0]["status"] == "correct" and wr[0]["heard"] == toks[0]
    assert body["change_vs_last"] is None
    assert body["feedback_source"] == "template"
    assert str(body["cwpm"]) in body["feedback_text_hi"]
    assert toks[2] in body["difficult_words"]
    assert body["band"] in {"red", "yellow", "green"}

    # second attempt: change_vs_last vs the PREVIOUS attempt
    fake_asr["words"] = words_for(p["text"], step=0.4)
    body2 = assess(client, child["id"], p["id"], audio_files["webm"]).json()
    assert body2["change_vs_last"] == body2["cwpm"] - body["cwpm"]
    assert body2["attempt_id"] != body["attempt_id"]

    # all audio deleted after success
    assert len(tmpdirs) == 2
    for d in tmpdirs:
        assert not os.path.exists(d)
    for wav in fake_asr["calls"]:
        assert not os.path.exists(wav)


def test_assess_empty_transcript_is_200(client, fake_asr, audio_files):
    child = make_child(client)
    p = client.get(f"/api/passages/next?child_id={child['id']}").json()
    fake_asr["words"] = []
    body = assess(client, child["id"], p["id"], audio_files["wav"], "audio/wav").json()
    assert body["cwpm"] == 0 and body["transcript"] == ""
    assert all(w == {"word": w["word"], "status": "skipped"} for w in body["word_results"])
    assert body["feedback_source"] == "template" and "फिर से" in body["feedback_text_hi"]


def test_assess_llm_feedback(client, fake_asr, audio_files, monkeypatch):
    child = make_child(client)
    p = client.get(f"/api/passages/next?child_id={child['id']}").json()
    fake_asr["words"] = words_for(p["text"])
    prompts = []

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/tags":
            return httpx.Response(200, json={"models": [{"name": settings.OLLAMA_MODEL}]})
        prompts.append(json.loads(request.content)["prompt"])
        n = prompts[-1].split("(CWPM) today: ")[1].split("\n")[0]
        return httpx.Response(200, json={"response": f"आज रिया ने {n} शब्द प्रति मिनट सही पढ़े। शाबाश!"})

    monkeypatch.setattr(settings, "LLM_ENABLED", True)
    monkeypatch.setattr(feedback, "_transport", httpx.MockTransport(handler))
    feedback.reset_cache()
    assert client.get("/api/health").json()["llm"] == "available"
    body = assess(client, child["id"], p["id"], audio_files["webm"]).json()
    assert body["feedback_source"] == "llm"
    assert f"{body['cwpm']} शब्द" in body["feedback_text_hi"]
    assert p["text"] not in prompts[0]  # passage text is never sent as a prompt


def test_assess_transcription_failure_deletes_audio(client, fake_asr, audio_files, tmpdirs):
    child = make_child(client)
    p = client.get(f"/api/passages/next?child_id={child['id']}").json()
    fake_asr["exc"] = RuntimeError("whisper exploded")
    assert_error(assess(client, child["id"], p["id"], audio_files["webm"]), 500, "internal_error")
    assert len(tmpdirs) == 1 and len(fake_asr["calls"]) == 1
    assert not os.path.exists(tmpdirs[0]) and not os.path.exists(fake_asr["calls"][0])


@pytest.mark.parametrize("kind,code,setup", [
    ("garbage", "audio_invalid", None),
    ("empty_wav", "no_speech", None),
    ("long", "audio_too_long", ("MAX_AUDIO_SEC", 3.0)),
    ("webm", "audio_too_large", ("MAX_AUDIO_BYTES", 1000)),
])
def test_assess_bad_audio(client, fake_asr, audio_files, tmpdirs, monkeypatch, kind, code, setup):
    if setup:
        monkeypatch.setattr(settings, *setup)
    child = make_child(client)
    p = client.get(f"/api/passages/next?child_id={child['id']}").json()
    assert_error(assess(client, child["id"], p["id"], audio_files[kind]), 400, code)
    assert fake_asr["calls"] == []
    assert tmpdirs and all(not os.path.exists(d) for d in tmpdirs)


def test_assess_empty_upload_is_invalid(client, fake_asr, tmpdirs):
    child = make_child(client)
    p = client.get(f"/api/passages/next?child_id={child['id']}").json()
    r = client.post("/api/assess", data={"child_id": str(child["id"]), "passage_id": str(p["id"])},
                    files={"audio": ("a.webm", b"", "audio/webm")})
    assert_error(r, 400, "audio_invalid")
    assert all(not os.path.exists(d) for d in tmpdirs)


def test_assess_not_found_and_loading(client, fake_asr, audio_files):
    child = make_child(client)
    p = client.get(f"/api/passages/next?child_id={child['id']}").json()
    assert_error(assess(client, 999, p["id"], audio_files["wav"]), 404, "child_not_found")
    assert_error(assess(client, child["id"], 9999, audio_files["wav"]), 404, "passage_not_found")
    asr._reset_for_tests(status_value="loading")
    started = []
    import app.routes.assess as assess_route
    monkeypatch = pytest.MonkeyPatch()
    monkeypatch.setattr(assess_route.asr, "start_background_load", lambda: started.append(1))
    try:
        assert_error(assess(client, child["id"], p["id"], audio_files["wav"]), 503, "asr_loading")
        assert started == [1]  # ASR_PRELOAD=False → lazy load kicked off
        asr._reset_for_tests(status_value="error")
        assert_error(assess(client, child["id"], p["id"], audio_files["wav"]), 503, "asr_error")
    finally:
        monkeypatch.undo()
    assert fake_asr["calls"] == []


# ---------------------------------------------------------------------------
# progress
# ---------------------------------------------------------------------------

def test_progress_shape(client, engine, fake_asr, audio_files):
    child = make_child(client)
    empty = client.get(f"/api/children/{child['id']}/progress").json()
    assert empty["attempts"] == [] and empty["best_cwpm"] == 0 and empty["streak_days"] == 0
    assert "शुरू" in empty["weekly_summary_hi"]

    cwpms = []
    for i in range(9):
        p = client.get(f"/api/passages/next?child_id={child['id']}").json()
        fake_asr["words"] = words_for(p["text"], step=0.6 - i * 0.03)
        cwpms.append(assess(client, child["id"], p["id"], audio_files["wav"], "audio/wav").json()["cwpm"])

    body = client.get(f"/api/children/{child['id']}/progress").json()
    assert set(body) == {"attempts", "weekly_summary_hi", "streak_days", "best_cwpm"}
    assert len(body["attempts"]) == 7
    assert [a["cwpm"] for a in body["attempts"]] == cwpms[-7:]  # oldest → newest
    a0 = body["attempts"][0]
    assert set(a0) == {"attempt_id", "started_at", "cwpm", "accuracy", "band"}
    assert a0["started_at"].endswith("Z")
    assert body["best_cwpm"] == max(cwpms)
    assert body["streak_days"] == 1
    assert body["weekly_summary_hi"]
