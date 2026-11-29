"""Adaptive passage selection (Agent 3): level pool, practice-word preference, never the last 2."""
from __future__ import annotations

from datetime import timedelta

import httpx
import pytest
from sqlmodel import Session

from app import db, feedback, levels
from app import passages as pl
from app.config import settings
from app.models import utcnow
from app.scoring import tokenise


@pytest.fixture()
def session(engine, monkeypatch):
    monkeypatch.setattr(settings, "LLM_ENABLED", False)
    feedback.reset_cache()
    db.init_db(engine)
    with Session(engine) as s:
        yield s
    feedback.reset_cache()


_T = {"t": utcnow() - timedelta(days=1)}


def _read(session, child, passage, wr=()):
    _T["t"] += timedelta(minutes=5)
    score = {"word_results": list(wr), "insertions": 0, "correct": 10, "total": 10, "cwpm": 30,
             "accuracy": 1.0, "duration_sec": 10.0, "long_pauses": [], "band": "yellow"}
    a = db.save_attempt(session, child.id, passage.id, score, "", "", "template",
                        started_at=_T["t"], language=passage.language)
    a.level = levels.get_level(session, child.id, passage.language)
    session.add(a)
    session.commit()


def test_level_pool_and_nearest_level(session):
    pool = pl.level_pool(session, 2, 3, "hi")
    assert len(pool) == 3 and {p.level for p in pool} == {3} and {p.grade for p in pool} == {2}
    # English Class 1 has levels 3 and 4 only → level 1 falls back to 3, level 5 to 4
    assert {p.level for p in pl.level_pool(session, 1, 1, "en")} == {3}
    assert {p.level for p in pl.level_pool(session, 1, 5, "en")} == {4}
    # equal distance → the easier level (English Class 2 has 3, 4, 5; Class 3 has 4, 5)
    assert {p.level for p in pl.level_pool(session, 3, 3, "en")} == {4}


def test_selection_is_level_aware(session):
    c = db.create_child(session, "रिया", 3, "lion")
    for lv in range(1, 6):
        levels.set_level(session, c.id, "hi", lv)
        p = pl.next_passage(session, c, "hi")
        assert (p.grade, p.level, p.language) == (3, lv, "hi")
        lo, hi = pl.LEVEL_WORDS[3][lv]
        assert lo <= len(tokenise(p.text)) <= hi


def test_never_repeats_the_last_two(session):
    c = db.create_child(session, "रिया", 2, "lion")
    seen = []
    for _ in range(9):
        p = pl.next_passage(session, c, "hi")
        assert p.id not in seen[-2:]
        seen.append(p.id)
        _read(session, c, p)
    assert len(set(seen)) == 3  # the level-1 pool, in a 3-cycle
    assert seen[:3] == seen[3:6] == seen[6:9]


def test_small_pool_relaxes_the_rule(session):
    # English Class 1 level 3 pool has a single passage → it is offered again
    c = db.create_child(session, "Riya", 1, "lion", reading_language="en")
    p1 = pl.next_passage(session, c, "en")
    _read(session, c, p1)
    assert pl.next_passage(session, c, "en").id == p1.id
    # English Class 1 level 4 has two passages → alternate, never the last
    levels.set_level(session, c.id, "en", 4)
    a = pl.next_passage(session, c, "en")
    _read(session, c, a)
    b = pl.next_passage(session, c, "en")
    assert b.id != a.id
    _read(session, c, b)
    assert pl.next_passage(session, c, "en").id == a.id


def test_prefers_passages_with_practice_words(session):
    c = db.create_child(session, "रिया", 1, "lion")
    pool = pl.level_pool(session, 1, 1, "hi")  # 3 passages, by id
    # "बकरी" (only in one pool passage) was missed while reading another passage
    target = next(p for p in pool if "बकरी" in p.text)
    first = next(p for p in pool if p.id != target.id)
    _read(session, c, first, wr=[{"word": "बकरी", "status": "wrong", "heard": "बकर"}])
    nxt = pl.next_passage(session, c, "hi")
    assert nxt.id == target.id  # preferred over plain round-robin
    _read(session, c, nxt, wr=[{"word": "बकरी", "status": "wrong", "heard": "बकर"}])
    # still a practice word, but the only passage containing it is one of the last 2 → plain rotation
    again = pl.next_passage(session, c, "hi")
    assert again.id not in (first.id, target.id)


def test_generation_uses_level_length_and_is_stored_with_level(session, monkeypatch):
    c = db.create_child(session, "रिया", 1, "lion")
    levels.set_level(session, c.id, "hi", 2)
    pool = pl.level_pool(session, 1, 2, "hi")
    _read(session, c, pool[0], wr=[{"word": "तोता", "status": "wrong", "heard": "तोटा"}])
    prompts = []
    story = "तोता पेड़ पर बैठा है। तोता हरा है। वह मीठा अमरूद खाता है। बच्चे तोता देखकर खुश होते हैं।"
    assert pl.validate_story(story, 1, ["तोता"], level=2)
    assert not pl.validate_story(story, 1, ["तोता"], level=5)  # too short for level 5

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/tags":
            return httpx.Response(200, json={"models": [{"name": settings.OLLAMA_MODEL}]})
        prompts.append(request.content.decode())
        return httpx.Response(200, json={"response": story})

    monkeypatch.setattr(settings, "LLM_ENABLED", True)
    monkeypatch.setattr(feedback, "_transport", httpx.MockTransport(handler))
    feedback.reset_cache()
    g = pl.next_passage(session, c, "hi")
    assert g.source == "generated" and g.level == 2 and g.grade == 1 and "तोता" in g.text
    assert "between 16 and 22 words" in prompts[0]
    assert pl.next_passage(session, c, "hi").id == g.id  # reused until read; no second call
    assert len(prompts) == 1


def test_word_range_and_blocklist():
    assert pl.word_range(1) == (20, 30)
    assert pl.word_range(1, 1) == (12, 18) and pl.word_range(3, 5) == (66, 78)
    assert pl.word_range(2, 9) == pl.word_range(2, 5)
    ok = "राजू बाज़ार गया। उसने आम खरीदे। माँ ने खीर बनाई। सब खुश हुए। दादी हँसी।"
    assert pl.validate_story(ok, 1, ["आम"], level=1)
    assert not pl.validate_story(ok.replace("आम", "बंदूक"), 1, ["बंदूक"], level=1)
