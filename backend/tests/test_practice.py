"""Practice words + practice check (Agent 3)."""
from __future__ import annotations

import os
import shutil
from datetime import datetime, timedelta

import pytest
from sqlmodel import Session

from app import asr, db, practice
from app.models import PracticeStat

NOW = datetime(2026, 11, 20, 12, 0)


@pytest.fixture()
def session(engine):
    db.init_db(engine)
    with Session(engine) as s:
        yield s


def _attempt(session, child_id, when, wr, lps=(), language="hi"):
    passage = db.list_passages(session, 2, language=language)[0]
    score = {"word_results": list(wr), "insertions": 0, "correct": 0, "total": len(wr), "cwpm": 30,
             "accuracy": 0.5, "duration_sec": 10.0, "long_pauses": list(lps), "band": "yellow"}
    return db.save_attempt(session, child_id, passage.id, score, "", "", "template", started_at=when, language=language)


def W(word, status="wrong"):
    return {"word": word, "status": status, "heard": "x"} if status != "skipped" else {"word": word, "status": status}


def test_practice_words_window_order_reason(session):
    c = db.create_child(session, "रिया", 2, "lion")
    # outside the 14-day window → ignored
    _attempt(session, c.id, NOW - timedelta(days=15), [W("पुराना")] * 5)
    _attempt(session, c.id, NOW - timedelta(days=5), [W("बाज़ार"), W("बाज़ार", "skipped"), W("खिड़की", "check"),
                                                      W("पानी", "skipped"), W("राम", "correct")],
             lps=[{"before_word": "उसने", "gap_sec": 4.0}])
    _attempt(session, c.id, NOW - timedelta(days=1), [W("खिड़की", "check"), W("पानी", "skipped"),
                                                      W("बाज़ार", "skipped")])
    _attempt(session, c.id, NOW - timedelta(days=1), [W("market")], language="en")  # other language
    words = practice.practice_words(session, c.id, "hi", now=NOW)
    assert words[0] == {"word": "बाज़ार", "reason": "skipped", "times": 3}  # 1 wrong + 2 skipped
    # खिड़की and पानी both 2 times; tie → most recent first (both last seen in the same attempt) → stable by word
    assert {w["word"] for w in words[1:3]} == {"खिड़की", "पानी"}
    assert {w["word"]: w["reason"] for w in words}["खिड़की"] == "check"
    assert words[3] == {"word": "उसने", "reason": "pause", "times": 1}
    assert "पुराना" not in {w["word"] for w in words} and "राम" not in {w["word"] for w in words}
    assert practice.practice_words(session, c.id, "en", now=NOW) == [{"word": "market", "reason": "wrong", "times": 1}]


def test_practice_words_tie_breaks(session):
    c = db.create_child(session, "रिया", 2, "lion")
    _attempt(session, c.id, NOW - timedelta(days=3), [W("पहला")])
    _attempt(session, c.id, NOW - timedelta(days=2), [W("दूसरा", "check")])
    _attempt(session, c.id, NOW - timedelta(days=1), [W("तीसरा", "skipped")])
    words = practice.practice_words(session, c.id, "hi", now=NOW)
    assert [w["word"] for w in words] == ["तीसरा", "दूसरा", "पहला"]  # same count → most recent first
    # reason tie order: wrong > skipped > check > pause
    _attempt(session, c.id, NOW - timedelta(hours=1), [W("बराबर", "check"), W("बराबर", "skipped")],
             lps=[{"before_word": "बराबर", "gap_sec": 3.5}])
    top = practice.practice_words(session, c.id, "hi", now=NOW)[0]
    assert top == {"word": "बराबर", "reason": "skipped", "times": 3}


def test_practice_words_max_five_and_mastery_excluded(session):
    c = db.create_child(session, "रिया", 2, "lion")
    _attempt(session, c.id, NOW - timedelta(days=1), [W(w) for w in ["क", "ख", "ग", "घ", "च", "छ", "ज"]])
    assert len(practice.practice_words(session, c.id, "hi", now=NOW)) == 5
    for _ in range(3):
        practice.check_word(session, c, "क", [{"word": "क"}], "hi")
    assert "क" not in {w["word"] for w in practice.practice_words(session, c.id, "hi", now=NOW)}


def test_mastery_needs_three_in_a_row(session):
    c = db.create_child(session, "रिया", 2, "lion")
    ok, bad = [{"word": "बाज़ार"}], [{"word": "बादल"}]
    r = practice.check_word(session, c, "बाज़ार", ok, "hi")
    assert r == {"word": "बाज़ार", "heard": "बाज़ार", "correct": True,
                 "feedback_text_hi": "शाबाश! 'बाज़ार' बिल्कुल सही।",
                 "feedback_text_en": "Well done! 'बाज़ार' is exactly right.",
                 "attempts": 1, "correct_streak": 1, "mastered": False}
    practice.check_word(session, c, "बाज़ार", ok, "hi")
    r = practice.check_word(session, c, "बाज़ार", bad, "hi")
    assert r["correct"] is False and r["correct_streak"] == 0 and r["mastered"] is False
    assert r["feedback_text_hi"] == "लगभग! फिर से सुनो और बोलो।"
    assert r["feedback_text_en"] == "Almost! Listen again and say it."
    practice.check_word(session, c, "बाज़ार", ok, "hi")
    practice.check_word(session, c, "बाज़ार", ok, "hi")
    r = practice.check_word(session, c, "बाज़ार", ok, "hi")
    assert r["mastered"] is True and r["attempts"] == 6 and r["correct_streak"] == 3
    stat = session.get(PracticeStat, (c.id, "hi", "बाज़ार"))
    assert stat.correct_count == 5 and stat.mastered_at is not None and stat.last_heard == "बाज़ार"
    # mastery is sticky even after a later miss
    assert practice.check_word(session, c, "बाज़ार", bad, "hi")["mastered"] is True


def test_match_rules():
    assert practice.is_match("बाज़ार", "बाजार")  # nukta normalised away
    assert practice.is_match("गाँव", "गांव")  # chandrabindu ≈ anusvara
    assert practice.is_match("खिड़की", "खिड़कि")  # ≥ 5 chars, 1 edit
    assert not practice.is_match("खिड़की", "खड़क")  # 2 edits
    assert not practice.is_match("राम", "रम")  # < 5 chars → exact only
    assert practice.is_match("Market", "market")
    assert practice.is_match("thought", "thougt") and not practice.is_match("cat", "cut")
    assert not practice.is_match("राम", "")


def test_any_recognised_token_counts(session):
    c = db.create_child(session, "रिया", 2, "lion")
    r = practice.check_word(session, c, "पानी", [{"word": "मैं"}, {"word": "पानी।"}], "hi")
    assert r["correct"] and r["heard"] == "मैं पानी"
    assert practice.check_word(session, c, "पानी", [], "hi")["correct"] is False


def test_clean_word():
    assert practice.clean_word("  बाज़ार। ") == "बाज़ार"
    assert practice.clean_word("") is None and practice.clean_word("   ") is None
    assert practice.clean_word("दो शब्द") is None and practice.clean_word("क" * 41) is None


# ---- HTTP ------------------------------------------------------------------------

needs_ffmpeg = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg not installed")


def _post(client, child_id, word, path, language=None):
    data = {"child_id": str(child_id), "word": word}
    if language:
        data["language"] = language
    with open(path, "rb") as fh:
        return client.post("/api/practice", data=data, files={"audio": (os.path.basename(path), fh, "audio/wav")})


@needs_ffmpeg
def test_practice_endpoints(client, fake_asr, audio_files, tmpdirs):
    from tests.helpers import assess, make_child, words_for

    child = make_child(client, grade=1)
    assert client.get(f"/api/children/{child['id']}/practice").json() == {"language": "hi", "words": []}
    p = client.get(f"/api/passages/next?child_id={child['id']}").json()
    fake_asr["words"] = words_for(p["text"], drop={2})
    assess(client, child["id"], p["id"], audio_files["wav"], "audio/wav")
    from app.scoring import tokenise
    target = tokenise(p["text"])[2]
    body = client.get(f"/api/children/{child['id']}/practice").json()
    assert body["words"] == [{"word": target, "reason": "skipped", "times": 1}]

    for i in range(3):
        fake_asr["words"] = [{"word": target, "start": 0.2, "end": 0.8, "prob": 0.9}]
        r = _post(client, child["id"], target, audio_files["wav"])
        assert r.status_code == 200, r.text
        assert r.json()["correct"] is True and r.json()["correct_streak"] == i + 1
    assert r.json()["mastered"] is True
    assert client.get(f"/api/children/{child['id']}/practice").json()["words"] == []
    assert tmpdirs and not any(os.path.exists(d) for d in tmpdirs)  # audio deleted

    fake_asr["words"] = [{"word": "कमल", "start": 0.2, "end": 0.8, "prob": 0.9}]
    r = _post(client, child["id"], "पानी", audio_files["wav"], language="hi").json()
    assert r["correct"] is False and r["heard"] == "कमल"


@needs_ffmpeg
def test_practice_errors(client, fake_asr, audio_files, monkeypatch):
    from tests.helpers import make_child

    child = make_child(client)
    assert _post(client, 9999, "पानी", audio_files["wav"]).json()["error"]["code"] == "child_not_found"
    for bad in ["", "   ", "दो शब्द", "क" * 41]:
        r = _post(client, child["id"], bad, audio_files["wav"])
        assert r.status_code == 422 and r.json()["error"]["code"] == "word_invalid", bad
    r = _post(client, child["id"], "पानी", audio_files["garbage"])
    assert r.status_code == 400 and r.json()["error"]["code"] == "audio_invalid"
    asr._reset_for_tests(model=None, status_value="loading")
    r = _post(client, child["id"], "पानी", audio_files["wav"])
    assert r.status_code == 503 and r.json()["error"]["code"] == "asr_loading"
    asr._reset_for_tests(model=None, status_value="error")
    assert _post(client, child["id"], "पानी", audio_files["wav"]).json()["error"]["code"] == "asr_error"


def test_practice_mock_asr_is_always_correct():
    """With ASR_MOCK, mode="word" returns the expected word exactly (used by E2E)."""
    words = asr.mock_words("खिड़की", 1.0, "word", "hi")
    assert [w["word"] for w in words] == ["खिड़की"]
    assert practice.is_match("खिड़की", words[0]["word"])


def test_sound_alike_practice_words_count_as_correct():
    """Spec §1b: recogniser confusions (aspiration, flap, vowel length, nasal) are not the child's mistake."""
    from app.practice import is_match

    assert is_match("घर", "गर") and is_match("पेड़", "पेर") and is_match("हैं", "है") and is_match("अच्छी", "अची")
    assert not is_match("घर", "घी") and not is_match("आम", "केला")
