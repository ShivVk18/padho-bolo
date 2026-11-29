"""WS /api/ws/read (contracts/ws-protocol.md) with ASR_MOCK (no real Whisper)."""
from __future__ import annotations

import threading
import time

import numpy as np
import pytest
from sqlmodel import Session, select
from starlette.websockets import WebSocketDisconnect

from app import asr, live
from app.config import settings
from app.models import Attempt
from app.scoring import tokenise
from tests.helpers import make_child

FRAME_SEC = 0.25


def pcm(seconds: float, amp: float = 0.3) -> bytes:
    n = int(seconds * 16000)
    t = np.arange(n) / 16000
    return (np.sin(2 * np.pi * 220 * t) * amp * 32767).astype("<i2").tobytes()


LOUD = pcm(FRAME_SEC)
QUIET = pcm(FRAME_SEC, 0.0)


@pytest.fixture()
def wsc(client, monkeypatch):
    monkeypatch.setattr(settings, "ASR_MOCK", True)
    monkeypatch.setattr(settings, "LIVE_ENABLED", True)
    monkeypatch.setattr(settings, "LIVE_INTERVAL_SEC", 0.05)
    monkeypatch.setattr(settings, "WS_IDLE_TIMEOUT_SEC", 5.0)
    monkeypatch.setattr(settings, "WS_START_TIMEOUT_SEC", 5.0)
    monkeypatch.setattr(settings, "SILENCE_STOP_SEC", 4.0)
    monkeypatch.setattr(settings, "MAX_AUDIO_SEC", 90.0)
    monkeypatch.setattr(settings, "MAX_LIVE_SESSIONS", 3)
    global TOKEN
    TOKEN = client.token  # v4: the parent's token goes in the start message
    child = make_child(client)
    passage = client.get(f"/api/passages/next?child_id={child['id']}").json()
    yield client, child, passage
    wait_for(lambda: live.manager.open_count == 0)


def wait_for(cond, timeout=3.0):
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        if cond():
            return True
        time.sleep(0.02)
    return cond()


def url(child, passage):
    return f"/api/ws/read?child_id={child['id']}&passage_id={passage['id']}"


TOKEN = ""


def start_msg(child, passage, **kw):
    return {"type": "start", "child_id": child["id"], "passage_id": passage["id"], "sample_rate": 16000,
            "token": TOKEN, **kw}


def attempts(engine):
    with Session(engine) as s:
        return list(s.exec(select(Attempt)).all())


def expect_close(ws, code):
    with pytest.raises(WebSocketDisconnect) as e:
        ws.receive_json()
    assert e.value.code == code


def expect_error(ws, code, close):
    msg = ws.receive_json()
    while msg["type"] == "partial":
        msg = ws.receive_json()
    assert msg["type"] == "error" and msg["code"] == code, msg
    assert msg["message_hi"] and msg["message_en"]
    expect_close(ws, close)


def stream(ws, seconds, frame=LOUD, pause=0.0):
    for _ in range(int(seconds / FRAME_SEC)):
        ws.send_bytes(frame)
        if pause:
            time.sleep(pause)


def read_until(ws, kind):
    seen = []
    while True:
        m = ws.receive_json()
        seen.append(m)
        if m["type"] in (kind, "error"):
            return m, seen


# ---- happy path ---------------------------------------------------------------

def test_full_flow_partials_then_final_saved_as_live(wsc, engine):
    client, child, passage = wsc
    n = len(tokenise(passage["text"]))
    with client.websocket_connect(url(child, passage)) as ws:
        ws.send_json(start_msg(child, passage, session_id="sess-1", client_attempt_id="cid-live-1"))
        ready = ws.receive_json()
        assert ready == {"type": "ready", "session_id": "sess-1", "max_audio_sec": 90, "live": True}
        stream(ws, 2.0, pause=0.03)
        time.sleep(0.2)
        ws.send_json({"type": "stop"})
        stopping, seen = read_until(ws, "stopping")
        assert stopping == {"type": "stopping", "reason": "user"}
        partials = [m for m in seen if m["type"] == "partial"]
        assert partials, seen
        idx = [p["current_index"] for p in partials]
        assert all(b >= a - 2 for a, b in zip(idx, idx[1:]))
        last = partials[-1]
        assert len(last["words"]) == n and [w["index"] for w in last["words"]] == list(range(n))
        assert {w["status"] for w in last["words"]} <= {"correct", "wrong", "pending"}
        assert last["current_index"] > 0
        final = ws.receive_json()
        assert final["type"] == "final"
        r = final["result"]
        assert r["source"] == "live" and r["client_attempt_id"] == "cid-live-1"
        assert r["child_id"] == child["id"] and r["passage_id"] == passage["id"]
        assert r["total"] == n and r["word_results"]
        expect_close(ws, 1000)
    saved = attempts(engine)
    assert len(saved) == 1 and saved[0].source == "live"
    assert client.get(f"/api/attempts/{r['attempt_id']}").json()["source"] == "live"
    ended = live.manager.recent[-1]
    assert ended.session_id == "sess-1" and ended.cleared and len(ended.pcm) == 0


def test_partial_marks_mock_wrong_word(wsc):
    client, child, passage = wsc
    with client.websocket_connect(url(child, passage)) as ws:
        ws.send_json(start_msg(child, passage))
        assert ws.receive_json()["type"] == "ready"
        stream(ws, 3.0, pause=0.03)  # mock live: 2.5 words/s → ≥ 7 words, index 4 wrong
        time.sleep(0.3)
        ws.send_json({"type": "stop"})
        _, seen = read_until(ws, "final")
    partials = [m for m in seen if m["type"] == "partial"]
    best = max(partials, key=lambda p: p["current_index"])
    if best["current_index"] > 5:
        assert best["words"][4]["status"] == "wrong"
        assert best["words"][0]["status"] == "correct"


def test_server_makes_session_id_and_retry_is_idempotent(wsc, engine):
    client, child, passage = wsc
    ids = []
    for _ in range(2):
        with client.websocket_connect(url(child, passage)) as ws:
            ws.send_json(start_msg(child, passage, client_attempt_id="same-cid"))
            ready = ws.receive_json()
            assert ready["session_id"]
            stream(ws, 1.0)
            ws.send_json({"type": "stop"})
            final, _ = read_until(ws, "final")
            ids.append(final["result"]["attempt_id"])
    assert ids[0] == ids[1] and len(attempts(engine)) == 1


def test_empty_final_transcript_all_skipped(wsc, monkeypatch):
    client, child, passage = wsc
    monkeypatch.setattr(live, "final_transcribe", lambda s, audio: [])
    with client.websocket_connect(url(child, passage)) as ws:
        ws.send_json(start_msg(child, passage))
        ws.receive_json()
        stream(ws, 0.5)
        ws.send_json({"type": "stop"})
        final, _ = read_until(ws, "final")
    r = final["result"]
    assert r["cwpm"] == 0 and {w["status"] for w in r["word_results"]} == {"skipped"}


def test_live_disabled_still_finalises(wsc, monkeypatch):
    client, child, passage = wsc
    monkeypatch.setattr(settings, "LIVE_ENABLED", False)
    with client.websocket_connect(url(child, passage)) as ws:
        ws.send_json(start_msg(child, passage))
        assert ws.receive_json()["live"] is False
        stream(ws, 1.5, pause=0.03)
        ws.send_json({"type": "stop"})
        final, seen = read_until(ws, "final")
    assert final["type"] == "final"
    assert not [m for m in seen if m["type"] == "partial"]


def test_final_uses_whole_buffer(wsc, monkeypatch):
    client, child, passage = wsc
    got = {}

    def fake_final(s, audio):
        got["sec"] = audio.size / 16000
        got["dtype"] = audio.dtype
        return []

    monkeypatch.setattr(live, "final_transcribe", fake_final)
    with client.websocket_connect(url(child, passage)) as ws:
        ws.send_json(start_msg(child, passage))
        ws.receive_json()
        stream(ws, 2.0)
        ws.send_json({"type": "stop"})
        read_until(ws, "final")
    assert got["sec"] == pytest.approx(2.0) and got["dtype"] == np.float32


# ---- auto stop -------------------------------------------------------------------

def test_silence_auto_stop(wsc):
    client, child, passage = wsc
    settings.SILENCE_STOP_SEC = 0.5
    with client.websocket_connect(url(child, passage)) as ws:
        ws.send_json(start_msg(child, passage))
        ws.receive_json()
        stream(ws, 1.0)
        stream(ws, 1.0, frame=QUIET)
        stopping, _ = read_until(ws, "stopping")
        assert stopping["reason"] == "silence"
        final, _ = read_until(ws, "final")
        assert final["type"] == "final"


def test_max_duration_auto_stop_ignores_later_audio(wsc):
    client, child, passage = wsc
    settings.MAX_AUDIO_SEC = 1.0
    with client.websocket_connect(url(child, passage)) as ws:
        ws.send_json(start_msg(child, passage))
        assert ws.receive_json()["max_audio_sec"] == 1
        stream(ws, 1.0)
        stopping, _ = read_until(ws, "stopping")
        assert stopping["reason"] == "max_duration"
        ws.send_bytes(LOUD)  # ignored
        final, _ = read_until(ws, "final")
        assert final["type"] == "final"


# ---- privacy: buffer cleared, nothing saved ------------------------------------------

def test_disconnect_mid_reading_discards(wsc, engine):
    client, child, passage = wsc
    with client.websocket_connect(url(child, passage)) as ws:
        ws.send_json(start_msg(child, passage, session_id="sess-drop"))
        ws.receive_json()
        stream(ws, 1.0)
        assert wait_for(lambda: "sess-drop" in live.manager.active and live.manager.active["sess-drop"].buffered_sec >= 1.0)
    assert wait_for(lambda: live.manager.open_count == 0)
    ended = live.manager.recent[-1]
    assert ended.session_id == "sess-drop" and ended.cleared and len(ended.pcm) == 0
    assert attempts(engine) == []


def test_cancel_discards_and_closes_1000(wsc, engine):
    client, child, passage = wsc
    with client.websocket_connect(url(child, passage)) as ws:
        ws.send_json(start_msg(child, passage, session_id="sess-cancel"))
        ws.receive_json()
        stream(ws, 1.0)
        ws.send_json({"type": "cancel"})
        expect_close(ws, 1000)
    assert wait_for(lambda: live.manager.open_count == 0)
    ended = live.manager.recent[-1]
    assert ended.session_id == "sess-cancel" and ended.cleared and len(ended.pcm) == 0
    assert attempts(engine) == []


def test_disconnect_during_final_pass_saves_nothing(wsc, engine, monkeypatch):
    client, child, passage = wsc
    entered, release = threading.Event(), threading.Event()

    def slow_final(s, audio):
        entered.set()
        release.wait(5)
        return asr.mock_words(s.passage_text, 2.0, "final", s.language)

    monkeypatch.setattr(live, "final_transcribe", slow_final)
    with client.websocket_connect(url(child, passage)) as ws:
        ws.send_json(start_msg(child, passage, session_id="sess-final-drop"))
        ws.receive_json()
        stream(ws, 1.0)
        ws.send_json({"type": "stop"})
        read_until(ws, "stopping")
        assert entered.wait(3)
    time.sleep(0.1)  # the server sees the disconnect while transcribing
    release.set()
    assert wait_for(lambda: live.manager.open_count == 0)
    assert attempts(engine) == []
    assert live.manager.recent[-1].cleared


def test_cancel_during_final_pass_saves_nothing(wsc, engine, monkeypatch):
    client, child, passage = wsc
    entered, release = threading.Event(), threading.Event()

    def slow_final(s, audio):
        entered.set()
        release.wait(5)
        return []

    monkeypatch.setattr(live, "final_transcribe", slow_final)
    with client.websocket_connect(url(child, passage)) as ws:
        ws.send_json(start_msg(child, passage))
        ws.receive_json()
        stream(ws, 0.5)
        ws.send_json({"type": "stop"})
        read_until(ws, "stopping")
        assert entered.wait(3)
        ws.send_json({"type": "cancel"})
        time.sleep(0.1)
        release.set()
        expect_close(ws, 1000)
    assert attempts(engine) == []


# ---- limits -------------------------------------------------------------------------

def test_busy_limit(wsc):
    client, child, passage = wsc
    settings.MAX_LIVE_SESSIONS = 1
    with client.websocket_connect(url(child, passage)) as first:
        first.send_json(start_msg(child, passage))
        assert first.receive_json()["type"] == "ready"
        with client.websocket_connect(url(child, passage)) as second:
            msg = second.receive_json()
            assert msg["code"] == "BUSY"
            assert msg["message_hi"] == "अभी बहुत बच्चे पढ़ रहे हैं। थोड़ी देर में फिर कोशिश कीजिए।"
            expect_close(second, 1013)
        first.send_json({"type": "cancel"})
        expect_close(first, 1000)
    assert wait_for(lambda: live.manager.open_count == 0)
    # the slot is free again
    with client.websocket_connect(url(child, passage)) as again:
        again.send_json(start_msg(child, passage))
        assert again.receive_json()["type"] == "ready"
        again.send_json({"type": "cancel"})


def test_idle_timeout(wsc):
    client, child, passage = wsc
    settings.WS_IDLE_TIMEOUT_SEC = 0.3
    with client.websocket_connect(url(child, passage)) as ws:
        ws.send_json(start_msg(child, passage))
        ws.receive_json()
        stream(ws, 0.5)
        expect_error(ws, "idle_timeout", 1000)


def test_start_timeout(wsc):
    client, child, passage = wsc
    settings.WS_START_TIMEOUT_SEC = 0.2
    with client.websocket_connect(url(child, passage)) as ws:
        expect_error(ws, "bad_message", 1008)


def test_skip_tick_when_previous_still_running(wsc, monkeypatch):
    client, child, passage = wsc
    calls, release = [], threading.Event()

    def slow_live(s, window, start):
        calls.append(start)
        release.wait(5)
        return []

    monkeypatch.setattr(live, "live_transcribe", slow_live)
    settings.LIVE_INTERVAL_SEC = 0.02
    with client.websocket_connect(url(child, passage)) as ws:
        ws.send_json(start_msg(child, passage, session_id="sess-skip"))
        ws.receive_json()
        stream(ws, 1.0)
        assert wait_for(lambda: len(calls) >= 1)
        time.sleep(0.3)
        s = live.manager.active["sess-skip"]
        assert len(calls) == 1 and s.ticks_skipped >= 3
        release.set()
        assert wait_for(lambda: s.ticks_run >= 1)
        ws.send_json({"type": "cancel"})


# ---- bad input --------------------------------------------------------------------------

@pytest.mark.parametrize("first", [
    "not json",
    '["start"]',
    '{"type":"stop"}',
    '{"type":"start","child_id":1,"passage_id":1,"sample_rate":8000}',
    '{"type":"start","passage_id":1,"sample_rate":16000}',
])
def test_bad_start_messages(wsc, first):
    client, child, passage = wsc
    with client.websocket_connect("/api/ws/read") as ws:
        ws.send_text(first)
        expect_error(ws, "bad_message", 1008)


def test_audio_before_ready(wsc):
    client, child, passage = wsc
    with client.websocket_connect(url(child, passage)) as ws:
        ws.send_bytes(LOUD)
        expect_error(ws, "bad_message", 1008)


def test_odd_frame_and_unknown_type(wsc):
    client, child, passage = wsc
    with client.websocket_connect(url(child, passage)) as ws:
        ws.send_json(start_msg(child, passage))
        ws.receive_json()
        ws.send_bytes(b"\x00\x01\x02")
        expect_error(ws, "bad_message", 1008)
    with client.websocket_connect(url(child, passage)) as ws:
        ws.send_json(start_msg(child, passage))
        ws.receive_json()
        ws.send_json({"type": "dance"})
        expect_error(ws, "bad_message", 1008)


def test_unknown_ids(wsc):
    client, child, passage = wsc
    with client.websocket_connect("/api/ws/read") as ws:
        ws.send_json(start_msg({"id": 9999}, passage))
        expect_error(ws, "child_not_found", 1008)
    with client.websocket_connect("/api/ws/read") as ws:
        ws.send_json(start_msg(child, {"id": 9999}))
        expect_error(ws, "passage_not_found", 1008)


def test_ids_from_query_string(wsc):
    client, child, passage = wsc
    with client.websocket_connect(url(child, passage)) as ws:
        ws.send_json({"type": "start", "sample_rate": 16000, "token": TOKEN})
        assert ws.receive_json()["type"] == "ready"
        ws.send_json({"type": "cancel"})


def test_asr_loading_and_error(wsc, monkeypatch):
    client, child, passage = wsc
    monkeypatch.setattr(settings, "ASR_MOCK", False)
    kicked = []
    monkeypatch.setattr(asr, "start_background_load", lambda: kicked.append(1))  # never load a real model
    asr._reset_for_tests(model=None, status_value="loading")
    with client.websocket_connect(url(child, passage)) as ws:
        ws.send_json(start_msg(child, passage))
        expect_error(ws, "asr_loading", 1013)
    assert kicked == [1]  # lazy mode (ASR_PRELOAD=False) starts loading on first use
    asr._reset_for_tests(model=None, status_value="error")
    with client.websocket_connect(url(child, passage)) as ws:
        ws.send_json(start_msg(child, passage))
        expect_error(ws, "asr_error", 1011)


def test_real_path_uses_transcribe_array(wsc, monkeypatch):
    """Non-mock: live ticks use the live model, the final pass the main model (both array-based)."""
    client, child, passage = wsc
    monkeypatch.setattr(settings, "ASR_MOCK", False)
    calls = []

    def fake_array(audio, language="hi", *, live=False):
        calls.append(("live" if live else "final", audio.dtype, language))
        return [{"word": tokenise(passage["text"])[0], "start": 0.1, "end": 0.4, "prob": 0.9}]

    monkeypatch.setattr(asr, "transcribe_array", fake_array)
    monkeypatch.setattr(asr, "_live_status", "ready")
    with client.websocket_connect(url(child, passage)) as ws:
        ws.send_json(start_msg(child, passage))
        assert ws.receive_json()["live"] is True
        stream(ws, 1.5, pause=0.03)
        time.sleep(0.2)
        ws.send_json({"type": "stop"})
        final, seen = read_until(ws, "final")
    assert final["result"]["correct"] == 1
    kinds = {c[0] for c in calls}
    assert kinds == {"live", "final"} and all(c[1] == np.float32 for c in calls)
    assert any(m["type"] == "partial" and m["current_index"] == 1 for m in seen)


def test_auth_required_and_ownership(wsc):
    """v4: no/unknown token → auth_required; another parent's child → child_not_found."""
    client, child, passage = wsc
    with client.websocket_connect("/api/ws/read") as ws:
        ws.send_json(start_msg(child, passage, token="nope"))
        expect_error(ws, "auth_required", 1008)
    other = client.post("/api/auth/register", json={"name": "पापा", "login": "9876543210", "password": "another-pass-1"}).json()
    with client.websocket_connect("/api/ws/read") as ws:
        ws.send_json(start_msg(child, passage, token=other["token"]))
        expect_error(ws, "child_not_found", 1008)
