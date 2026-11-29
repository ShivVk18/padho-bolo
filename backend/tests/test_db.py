from datetime import date, datetime, timedelta, timezone

import pytest
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine, select

from app import db
from app.models import Attempt, Passage, WordStat
from app.scoring import score, tokenise
from app.seed.passages import SEED_PASSAGES, SEED_PASSAGES_EN, seed_passages


@pytest.fixture()
def engine():
    eng = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    db.init_db(eng)
    yield eng
    SQLModel.metadata.drop_all(eng)


@pytest.fixture()
def session(engine):
    with Session(engine) as s:
        yield s


def _score(cwpm: int, word_results=None, long_pauses=None) -> dict:
    return {
        "word_results": word_results or [{"word": "राम", "status": "correct", "heard": "राम"}],
        "insertions": 0,
        "correct": 1,
        "total": 1,
        "cwpm": cwpm,
        "accuracy": 1.0,
        "duration_sec": 10.0,
        "long_pauses": long_pauses or [],
        "difficult_words": [],
        "band": "yellow",
    }


def _local_noon_utc(d: date) -> datetime:
    """Naive UTC datetime corresponding to local noon on date d."""
    local = datetime(d.year, d.month, d.day, 12, 0).astimezone()
    return local.astimezone(timezone.utc).replace(tzinfo=None)


# ---- seed ----------------------------------------------------------------------


def test_seed_word_counts() -> None:
    # v3 (A3): ranges are per (grade, level) — see app.passages.LEVEL_WORDS and tests/test_seed.py.
    from app.passages import LEVEL_WORDS

    by_grade: dict[int, int] = {}
    for p in SEED_PASSAGES:
        n = len(tokenise(p["text"]))
        lo, hi = LEVEL_WORDS[p["grade"]][p["level"]]
        assert lo <= n <= hi, (p["grade"], p["level"], n, p["text"][:30])
        assert p["text"].rstrip().endswith("।")
        by_grade[p["grade"]] = by_grade.get(p["grade"], 0) + 1
    assert by_grade == {1: 15, 2: 15, 3: 15}


def test_seed_class3_conjuncts() -> None:
    text = " ".join(p["text"] for p in SEED_PASSAGES if p["grade"] == 3)
    for conj in ["क्ष", "त्र", "श्र", "द्ध", "स्त"]:
        assert conj in text, conj


def test_init_db_seeds_once(engine, session) -> None:
    assert len(session.exec(select(Passage)).all()) == 54  # v3: 45 Hindi + 9 English
    db.init_db(engine)
    assert seed_passages(session) == 0
    assert len(session.exec(select(Passage)).all()) == 54
    assert all(p.source == "seed" for p in db.list_passages(session, 2))
    assert all(p.language == "hi" for p in db.list_passages(session, 2))
    assert len(db.list_passages(session, 2, language="en")) == 3
    assert all(p.language == "en" for p in db.list_passages(session, 1, language="en"))
    assert len(db.list_passages(session, 3, source="seed")) == 15
    assert db.list_passages(session, 3, source="generated") == []


# ---- children & passages ---------------------------------------------------------


def test_children_crud(session) -> None:
    a = db.create_child(session, "रिया", 2, "lion")
    b = db.create_child(session, "आरव", 1, "owl")
    assert a.id is not None and a.created_at.tzinfo is None
    assert [c.id for c in db.list_children(session)] == [a.id, b.id]
    assert db.get_child(session, a.id).name == "रिया"
    assert db.get_child(session, 9999) is None


def test_create_get_passage(session) -> None:
    p = db.create_passage(session, 2, "नई कहानी।")
    assert p.source == "generated"
    assert db.get_passage(session, p.id).text == "नई कहानी।"
    assert db.get_passage(session, 9999) is None


def test_delete_child_cascade(session) -> None:
    c = db.create_child(session, "रिया", 2, "lion")
    other = db.create_child(session, "आरव", 2, "owl")
    wr = [{"word": "बाज़ार", "status": "wrong", "heard": "बजार"}]
    db.save_attempt(session, c.id, 1, _score(30, wr), "बजार", "ठीक", "template")
    db.save_attempt(session, other.id, 1, _score(30, wr), "बजार", "ठीक", "template")
    assert db.delete_child_cascade(session, c.id) is True
    assert db.get_child(session, c.id) is None
    assert session.exec(select(Attempt).where(Attempt.child_id == c.id)).all() == []
    assert session.exec(select(WordStat).where(WordStat.child_id == c.id)).all() == []
    assert len(session.exec(select(Attempt).where(Attempt.child_id == other.id)).all()) == 1
    assert db.delete_child_cascade(session, c.id) is False


# ---- attempts --------------------------------------------------------------------


def test_save_attempt_with_real_score_and_wordstats(session) -> None:
    c = db.create_child(session, "रिया", 2, "lion")
    p = db.list_passages(session, 1)[0]
    rec = [{"word": w, "start": float(i), "end": float(i) + 0.5, "prob": 0.9} for i, w in enumerate(tokenise(p.text)[:5])]
    s = score(p.text, rec, grade=1)
    a = db.save_attempt(session, c.id, p.id, s, " ".join(r["word"] for r in rec), "शाबाश", "template")
    assert a.id is not None
    assert a.word_results == s["word_results"]
    assert a.cwpm == s["cwpm"] and a.band == s["band"]
    skipped = {w["word"] for w in s["word_results"] if w["status"] == "skipped"}
    stats = {ws.word: ws for ws in session.exec(select(WordStat)).all()}
    assert set(stats) == skipped
    assert all(ws.skipped_count >= 1 for ws in stats.values())


def test_save_attempt_wordstat_rules(session) -> None:
    c = db.create_child(session, "रिया", 2, "lion")
    wr = [
        {"word": "बाज़ार", "status": "wrong", "heard": "बजार"},
        {"word": "खिड़की", "status": "check", "heard": "खिडकि"},
        {"word": "पानी", "status": "skipped"},
        {"word": "राम", "status": "correct", "heard": "राम"},
        {"word": "उसने", "status": "correct", "heard": "उसने"},
    ]
    lps = [{"before_word": "उसने", "gap_sec": 4.2}, {"before_word": "बाज़ार", "gap_sec": 3.5}]
    t0 = datetime(2026, 1, 1, 10, 0)
    db.save_attempt(session, c.id, 1, _score(30, wr, lps), "", "", "template", started_at=t0)
    stats = {ws.word: ws for ws in session.exec(select(WordStat)).all()}
    assert set(stats) == {"बाज़ार", "खिड़की", "पानी", "उसने"}
    assert (stats["बाज़ार"].wrong_count, stats["बाज़ार"].check_count) == (1, 0)  # already counted
    assert stats["खिड़की"].check_count == 1
    assert stats["पानी"].skipped_count == 1
    assert stats["उसने"].check_count == 1  # long pause only
    assert "राम" not in stats

    t1 = t0 + timedelta(days=1)
    db.save_attempt(session, c.id, 1, _score(35, wr[:1]), "", "", "template", started_at=t1)
    session.expire_all()
    s = session.get(WordStat, (c.id, "hi", "बाज़ार"))
    assert s.wrong_count == 2 and s.last_seen == t1


def test_recent_last_best_last_passage(session) -> None:
    c = db.create_child(session, "रिया", 2, "lion")
    assert db.last_attempt(session, c.id) is None
    assert db.last_passage_id(session, c.id) is None
    assert db.best_cwpm(session, c.id) == 0
    assert db.recent_attempts(session, c.id) == []
    base = datetime(2026, 1, 1, 10, 0)
    for i in range(9):
        db.save_attempt(session, c.id, (i % 3) + 1, _score(20 + i), "", "", "template", started_at=base + timedelta(hours=i))
    recent = db.recent_attempts(session, c.id)
    assert [a.cwpm for a in recent] == [22, 23, 24, 25, 26, 27, 28]
    assert db.recent_attempts(session, c.id, n=2)[-1].cwpm == 28
    assert db.last_attempt(session, c.id).cwpm == 28
    assert db.last_passage_id(session, c.id) == (8 % 3) + 1
    assert db.best_cwpm(session, c.id) == 28


def test_weekly_stats(session) -> None:
    c = db.create_child(session, "रिया", 2, "lion")
    now = datetime(2026, 3, 10, 12, 0)
    assert db.weekly_stats(session, c.id, now=now) == {
        "count": 0, "avg_cwpm": 0, "best_cwpm": 0, "first_cwpm": 0, "last_cwpm": 0, "days_practised": 0,
    }
    db.save_attempt(session, c.id, 1, _score(99), "", "", "template", started_at=now - timedelta(days=8))
    db.save_attempt(session, c.id, 1, _score(30), "", "", "template", started_at=now - timedelta(days=5))
    db.save_attempt(session, c.id, 1, _score(35), "", "", "template", started_at=now - timedelta(days=5, hours=-1))
    db.save_attempt(session, c.id, 1, _score(40), "", "", "template", started_at=now - timedelta(days=1))
    st = db.weekly_stats(session, c.id, now=now)
    assert st["count"] == 3
    assert st["avg_cwpm"] == 35
    assert st["best_cwpm"] == 40
    assert st["first_cwpm"] == 30 and st["last_cwpm"] == 40
    assert 2 <= st["days_practised"] <= 3  # local-date bucketing


def test_streak_days(session) -> None:
    c = db.create_child(session, "रिया", 2, "lion")
    today = date(2026, 3, 10)
    assert db.streak_days(session, c.id, today=today) == 0
    for d in (1, 2, 3, 5):  # yesterday, -2, -3, gap, -5
        db.save_attempt(session, c.id, 1, _score(30), "", "", "template", started_at=_local_noon_utc(today - timedelta(days=d)))
    assert db.streak_days(session, c.id, today=today) == 3  # ending yesterday
    db.save_attempt(session, c.id, 1, _score(30), "", "", "template", started_at=_local_noon_utc(today))
    db.save_attempt(session, c.id, 1, _score(30), "", "", "template", started_at=_local_noon_utc(today))
    assert db.streak_days(session, c.id, today=today) == 4
    assert db.streak_days(session, c.id, today=today + timedelta(days=2)) == 0


def test_top_difficult_words(session) -> None:
    c = db.create_child(session, "रिया", 2, "lion")
    assert db.top_difficult_words(session, c.id) == []
    t = datetime(2026, 1, 1, 10, 0)
    a = [{"word": "बाज़ार", "status": "wrong", "heard": "x"}, {"word": "पानी", "status": "skipped"}]
    db.save_attempt(session, c.id, 1, _score(30, a), "", "", "template", started_at=t)
    b = [{"word": "बाज़ार", "status": "check", "heard": "x"}, {"word": "खेत", "status": "wrong", "heard": "x"}]
    db.save_attempt(session, c.id, 1, _score(30, b), "", "", "template", started_at=t + timedelta(hours=1))
    # बाज़ार total 2; खेत and पानी total 1 -> खेत newer
    assert db.top_difficult_words(session, c.id) == ["बाज़ार", "खेत", "पानी"]
    assert db.top_difficult_words(session, c.id, n=1) == ["बाज़ार"]


def test_get_session_and_module_engine() -> None:
    assert db.engine is not None
    gen = db.get_session()
    s = next(gen)
    assert isinstance(s, Session)
    gen.close()


def test_make_engine_creates_sqlite_dir(tmp_path) -> None:
    target = tmp_path / "nested" / "dir" / "x.db"
    eng = db.make_engine(f"sqlite:///{target}")
    db.init_db(eng)
    assert target.exists()
    eng.dispose()


# ---- v2: English seeds, language scoping, v1 migration ----------------------------


def test_seed_english_word_counts() -> None:
    ranges = {1: (20, 30), 2: (40, 50), 3: (60, 70)}
    by_grade: dict[int, int] = {}
    for p in SEED_PASSAGES_EN:
        n = len(tokenise(p["text"]))
        lo, hi = ranges[p["grade"]]
        assert lo <= n <= hi, (p["grade"], n, p["text"][:30])
        assert p["text"].isascii()
        by_grade[p["grade"]] = by_grade.get(p["grade"], 0) + 1
    assert by_grade == {1: 3, 2: 3, 3: 3}
    c3 = " ".join(p["text"] for p in SEED_PASSAGES_EN if p["grade"] == 3).lower()
    for w in ["thought", "through", "because", "station"]:
        assert w in c3, w


def test_seed_adds_missing_language_only(session) -> None:
    for p in db.list_passages(session, 1, language="en") + db.list_passages(session, 2, language="en") + db.list_passages(
        session, 3, language="en"
    ):
        session.delete(p)
    session.commit()
    assert seed_passages(session) == 9
    assert seed_passages(session) == 0


def test_child_reading_language_and_update(session) -> None:
    c = db.create_child(session, "Riya", 2, "lion")
    assert c.reading_language == "hi"
    c2 = db.create_child(session, "Ravi", 1, "owl", reading_language="en")
    assert c2.reading_language == "en"
    u = db.update_child(session, c.id, reading_language="en", name=None, grade=3)
    assert u is not None and u.reading_language == "en" and u.grade == 3 and u.name == "Riya"
    assert db.update_child(session, 9999, grade=1) is None


def test_language_scoped_helpers(session) -> None:
    c = db.create_child(session, "Riya", 2, "lion")
    hi_p = db.list_passages(session, 2)[0]
    en_p = db.list_passages(session, 2, language="en")[0]
    base = datetime(2026, 1, 1, 10, 0)
    wr_hi = [{"word": "बाज़ार", "status": "wrong", "heard": "बजार"}]
    wr_en = [{"word": "market", "status": "skipped"}]
    db.save_attempt(session, c.id, hi_p.id, _score(30, wr_hi), "", "", "template", started_at=base)
    a_en = db.save_attempt(session, c.id, en_p.id, _score(55, wr_en), "", "", "template", started_at=base + timedelta(hours=1))
    assert a_en.language == "en"  # taken from the passage
    assert db.last_attempt(session, c.id).language == "en"
    assert db.last_attempt(session, c.id, "hi").cwpm == 30
    assert db.last_passage_id(session, c.id, "hi") == hi_p.id
    assert db.best_cwpm(session, c.id) == 55 and db.best_cwpm(session, c.id, "hi") == 30
    assert [a.cwpm for a in db.recent_attempts(session, c.id, language="en")] == [55]
    assert len(db.recent_attempts(session, c.id)) == 2
    assert db.top_difficult_words(session, c.id, language="en") == ["market"]
    assert db.top_difficult_words(session, c.id, language="hi") == ["बाज़ार"]
    assert set(db.top_difficult_words(session, c.id)) == {"market", "बाज़ार"}
    assert session.get(WordStat, (c.id, "en", "market")).skipped_count == 1
    assert db.weekly_stats(session, c.id, now=base + timedelta(days=1), language="hi")["count"] == 1
    assert db.weekly_stats(session, c.id, now=base + timedelta(days=1))["count"] == 2


V1_SCHEMA = """
CREATE TABLE child (id INTEGER NOT NULL PRIMARY KEY, name VARCHAR NOT NULL, grade INTEGER NOT NULL,
  avatar VARCHAR NOT NULL, created_at DATETIME NOT NULL);
CREATE TABLE passage (id INTEGER NOT NULL PRIMARY KEY, grade INTEGER NOT NULL, text VARCHAR NOT NULL,
  source VARCHAR NOT NULL, created_at DATETIME NOT NULL);
CREATE INDEX ix_passage_grade ON passage (grade);
CREATE TABLE attempt (id INTEGER NOT NULL PRIMARY KEY, child_id INTEGER NOT NULL REFERENCES child (id),
  passage_id INTEGER NOT NULL REFERENCES passage (id), started_at DATETIME NOT NULL, duration_sec FLOAT NOT NULL,
  transcript VARCHAR NOT NULL, word_results JSON NOT NULL, insertions INTEGER NOT NULL, correct INTEGER NOT NULL,
  total INTEGER NOT NULL, cwpm INTEGER NOT NULL, accuracy FLOAT NOT NULL, long_pauses JSON NOT NULL,
  band VARCHAR NOT NULL, feedback_text VARCHAR NOT NULL, feedback_source VARCHAR NOT NULL);
CREATE TABLE wordstat (child_id INTEGER NOT NULL REFERENCES child (id), word VARCHAR NOT NULL,
  wrong_count INTEGER NOT NULL, check_count INTEGER NOT NULL, skipped_count INTEGER NOT NULL,
  last_seen DATETIME NOT NULL, PRIMARY KEY (child_id, word));
INSERT INTO child VALUES (1, 'रिया', 2, 'lion', '2026-01-01 10:00:00');
INSERT INTO passage VALUES (1, 1, 'हमारी गाय का नाम लाली है।', 'seed', '2026-01-01 09:00:00');
INSERT INTO attempt VALUES (1, 1, 1, '2026-01-01 10:05:00', 12.5, 'हमारी गाय', '[]', 0, 5, 6, 24, 0.833, '[]',
  'red', 'आज रिया ने 24 शब्द...', 'template');
INSERT INTO wordstat VALUES (1, 'बाज़ार', 2, 1, 0, '2026-01-01 10:05:00');
"""


def test_init_db_migrates_v1_database_in_place(tmp_path) -> None:
    import sqlite3

    from sqlalchemy import inspect

    path = tmp_path / "v1.db"
    con = sqlite3.connect(path)
    con.executescript(V1_SCHEMA)
    con.commit()
    con.close()

    eng = db.make_engine(f"sqlite:///{path}")
    db.init_db(eng)
    db.init_db(eng)  # idempotent

    insp = inspect(eng)
    assert "reading_language" in {c["name"] for c in insp.get_columns("child")}
    assert "language" in {c["name"] for c in insp.get_columns("passage")}
    assert "language" in {c["name"] for c in insp.get_columns("attempt")}
    assert "language" in {c["name"] for c in insp.get_columns("wordstat")}
    assert "wordstat_v1" not in insp.get_table_names()
    assert set(insp.get_pk_constraint("wordstat")["constrained_columns"]) == {"child_id", "language", "word"}

    with Session(eng) as s:
        child = db.get_child(s, 1)
        assert child.name == "रिया" and child.reading_language == "hi"
        att = db.last_attempt(s, 1)
        assert att.cwpm == 24 and att.language == "hi"
        stat = s.get(WordStat, (1, "hi", "बाज़ार"))
        assert stat is not None and stat.wrong_count == 2 and stat.check_count == 1
        # v3: seeding upserts by text, so the v1 row is kept and all 15 Class 1 Hindi seeds are added
        assert len(db.list_passages(s, 1, source="seed", language="hi")) == 16
        assert len(db.list_passages(s, 1, source="seed", language="en")) == 3
        # new data still works after migration
        en_p = db.list_passages(s, 2, language="en")[0]
        db.save_attempt(s, 1, en_p.id, _score(40, [{"word": "kite", "status": "wrong", "heard": "kit"}]), "", "", "template")
        assert db.top_difficult_words(s, 1, language="en") == ["kite"]
    eng.dispose()
