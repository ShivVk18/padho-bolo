"""Levels (Agent 3): up after 3 green ≥ 90 % attempts at the level, gently down after 3 reds."""
from __future__ import annotations

import shutil

import pytest
from sqlmodel import Session

from app import db, levels
from app.models import ChildLevel
from tests.helpers import assess, make_child, words_for


@pytest.fixture()
def session(engine):
    db.init_db(engine)
    with Session(engine) as s:
        yield s


def _read(session, child, band="green", accuracy=1.0, language="hi"):
    """Save an attempt the way finalize_attempt does (level recorded first) and apply levelling."""
    passage = db.list_passages(session, int(child.grade), language=language)[0]
    level_now = levels.get_level(session, child.id, language)
    score = {"word_results": [], "insertions": 0, "correct": 9, "total": 10, "cwpm": 50,
             "accuracy": accuracy, "duration_sec": 10.0, "long_pauses": [], "band": band}
    a = db.save_attempt(session, child.id, passage.id, score, "", "", "template", language=language)
    a.level = level_now
    session.add(a)
    session.commit()
    return levels.apply_attempt(session, child, a)


def test_starts_at_level_one(session):
    c = db.create_child(session, "रिया", 2, "lion")
    info = levels.level_info(session, c, "hi")
    assert info == {"language": "hi", "grade": 2, "level": 1, "max_level": 5, "progress_to_next": 0.0,
                    "rule_hi": levels.RULE_HI, "rule_en": levels.RULE_EN}


def test_level_up_after_three_green_and_accurate(session):
    c = db.create_child(session, "रिया", 2, "lion")
    assert _read(session, c) is None
    assert levels.level_info(session, c, "hi")["progress_to_next"] == pytest.approx(0.333)
    assert _read(session, c) is None
    assert levels.level_info(session, c, "hi")["progress_to_next"] == pytest.approx(0.667)
    change = _read(session, c)
    assert change == {"from": 1, "to": 2, "direction": "up",
                      "message_hi": "बधाई हो! रिया अब लेवल 2 पर है!",
                      "message_en": "Congratulations! रिया is now on level 2!"}
    assert levels.get_level(session, c.id, "hi") == 2
    # the streak restarts at the new level
    assert levels.level_info(session, c, "hi")["progress_to_next"] == 0.0
    assert _read(session, c) is None and _read(session, c) is None
    assert _read(session, c)["to"] == 3


def test_accuracy_below_90_or_non_green_breaks_the_streak(session):
    c = db.create_child(session, "रिया", 2, "lion")
    _read(session, c)
    _read(session, c)
    assert _read(session, c, accuracy=0.89) is None  # green but not accurate enough
    assert levels.level_info(session, c, "hi")["progress_to_next"] == 0.0
    _read(session, c)
    _read(session, c, band="yellow")
    assert _read(session, c) is None
    assert levels.get_level(session, c.id, "hi") == 1


def test_max_level_is_five(session):
    c = db.create_child(session, "रिया", 2, "lion")
    levels.set_level(session, c.id, "hi", 5)
    for _ in range(4):
        assert _read(session, c) is None
    info = levels.level_info(session, c, "hi")
    assert info["level"] == 5 and info["progress_to_next"] == 1.0


def test_level_down_is_gentle_and_never_below_one(session):
    c = db.create_child(session, "रिया", 2, "lion")
    levels.set_level(session, c.id, "hi", 3)
    assert _read(session, c, band="red") is None
    assert _read(session, c, band="red") is None
    change = _read(session, c, band="red")
    assert change["direction"] == "down" and (change["from"], change["to"]) == (3, 2)
    assert change["message_hi"] == "आज आसान कहानी पढ़ेंगे।"
    for neg in ("कमज़ोर", "खराब", "फेल", "नीचे", "गिर"):
        assert neg not in change["message_hi"]
    for neg in ("fail", "bad", "weak", "down", "drop"):
        assert neg not in change["message_en"].lower()
    # a red streak at the new level is counted afresh
    assert _read(session, c, band="red") is None and _read(session, c, band="red") is None
    assert _read(session, c, band="red")["to"] == 1
    for _ in range(3):
        assert _read(session, c, band="red") is None  # min 1
    assert levels.get_level(session, c.id, "hi") == 1


def test_mixed_reds_do_not_level_down(session):
    c = db.create_child(session, "रिया", 2, "lion")
    levels.set_level(session, c.id, "hi", 2)
    _read(session, c, band="red")
    _read(session, c, band="yellow")
    _read(session, c, band="red")
    assert _read(session, c, band="red") is None
    assert levels.get_level(session, c.id, "hi") == 2


def test_levels_are_per_language(session):
    c = db.create_child(session, "रिया", 2, "lion")
    for _ in range(3):
        _read(session, c, language="en")
    assert levels.get_level(session, c.id, "en") == 2
    assert levels.get_level(session, c.id, "hi") == 1
    assert session.get(ChildLevel, (c.id, "en")).level == 2


@pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg not installed")
def test_level_endpoint_and_assess_level_change(client, fake_asr, audio_files):
    child = make_child(client, grade=1)
    r = client.get(f"/api/children/{child['id']}/level")
    assert r.status_code == 200 and r.json()["level"] == 1 and r.json()["language"] == "hi"
    assert client.get(f"/api/children/{child['id']}/level?language=en").json()["language"] == "en"
    assert client.get("/api/children/9999/level").status_code == 404

    changes = []
    for _ in range(3):
        p = client.get(f"/api/passages/next?child_id={child['id']}").json()
        assert p["level"] == 1
        fake_asr["words"] = words_for(p["text"])  # fast + all correct → green, accuracy 1.0
        body = assess(client, child["id"], p["id"], audio_files["wav"], "audio/wav").json()
        assert body["level"] == 1
        changes.append(body["level_change"])
    assert changes[:2] == [None, None]
    assert changes[2]["direction"] == "up" and changes[2]["to"] == 2
    info = client.get(f"/api/children/{child['id']}/level").json()
    assert info["level"] == 2 and info["progress_to_next"] == 0.0
    nxt = client.get(f"/api/passages/next?child_id={child['id']}").json()
    assert nxt["level"] == 2  # selection follows the level
