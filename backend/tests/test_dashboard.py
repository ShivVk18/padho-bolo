"""Dashboard + overview (Agent 4): reading-health formula, KPI windows, calendar, overview, 404s."""
from __future__ import annotations

from datetime import datetime, timedelta

import pytest
from sqlmodel import Session, select

from app import dashboard, db
from app.models import Child, Passage, PracticeStat, utcnow
from tests.helpers import make_child

NOW = datetime(2026, 11, 20, 10, 0, 0)  # naive UTC


def _score(cwpm=40, accuracy=0.9, band="yellow", duration=30.0, statuses=None, pauses=0):
    statuses = statuses or ["correct"] * 9 + ["wrong"]
    words = [{"word": f"w{i}", "status": s} for i, s in enumerate(statuses)]
    return {
        "word_results": words, "insertions": 0, "correct": statuses.count("correct"), "total": len(statuses),
        "cwpm": cwpm, "accuracy": accuracy, "duration_sec": duration,
        "long_pauses": [{"before_word": "w0", "gap_sec": 3.5}] * pauses, "difficult_words": [], "band": band,
    }


def _passage(s: Session, language="hi") -> Passage:
    return s.exec(select(Passage).where(Passage.language == language)).first()


def _add(s: Session, child_id: int, days_ago: float, now=NOW, language="hi", **kw):
    p = _passage(s, language)
    return db.save_attempt(s, child_id, p.id, _score(**kw), "t", "f", "template",
                           started_at=now - timedelta(days=days_ago), language=language)


@pytest.fixture()
def child(client, engine):
    c = make_child(client, name="रिया", grade=2)
    with Session(engine) as s:
        yield s, s.get(Child, c["id"])


# ---- pure formula ------------------------------------------------------------------------------

def test_formula_perfect_and_caps():
    # speed capped at 1 even far above benchmark
    assert dashboard.health_score(200, 45, 1.0, 1.0, 7) == 100
    assert dashboard.health_score(45, 45, 1.0, 1.0, 7) == 100
    assert dashboard.health_score(None, 45, None, 0.0, 0) == 0
    # days > 7 and accuracy > 1 are clamped
    assert dashboard.health_score(45, 45, 1.5, 1.0, 9) == 100


def test_formula_weights():
    # half speed (20) + 0.8 acc (20) + steady (10) + 3/7 days (6.43) = 56.43 → 56
    assert dashboard.health_score(22.5, 45, 0.8, 0.5, 3) == 56
    # rounding half up: 40*0.5 + 25*0.5 + 0 + 0 = 32.5 → 33
    assert dashboard.health_score(10, 20, 0.5, 0.0, 0) == 33


def test_bands():
    assert dashboard.health_status(100) == "strong"
    assert dashboard.health_status(70) == "strong"
    assert dashboard.health_status(69) == "growing"
    assert dashboard.health_status(40) == "growing"
    assert dashboard.health_status(39) == "needs_support"
    assert dashboard.health_status(0) == "needs_support"


def test_trend_factor():
    assert dashboard.trend_factor(None, 30) == 0.5
    assert dashboard.trend_factor(30, None) == 0.5
    assert dashboard.trend_factor(32, 30) == 1.0
    assert dashboard.trend_factor(31.9, 30) == 0.5
    assert dashboard.trend_factor(28, 30) == 0.0
    assert dashboard.trend_factor(28.5, 30) == 0.5


def test_benchmark_constants():
    assert dashboard.BENCHMARKS["hi"] == {1: (25, 45), 2: (45, 60), 3: (60, 75)}
    assert dashboard.BENCHMARKS["en"] == {1: (20, 40), 2: (30, 60), 3: (40, 80)}


# ---- build_dashboard ---------------------------------------------------------------------------

def test_empty_child(child):
    s, c = child
    d = dashboard.build_dashboard(s, c, "hi", now=NOW)
    assert d["language"] == "hi"
    assert d["child"] == {"id": c.id, "name": "रिया", "grade": 2, "avatar": "lion", "level": 1, "progress_to_next": 0.0}
    rh = d["reading_health"]
    assert rh["score"] == 0 and rh["status"] == "growing"
    assert "पहली कहानी" in rh["summary_hi"] and "fail" not in rh["summary_en"].lower()
    k = d["kpis"]
    assert k["latest_cwpm"] is None and k["avg_cwpm_7d"] is None and k["change_vs_prev_7d"] is None
    assert k["accuracy_7d"] is None
    assert k["streak_days"] == 0 and k["total_attempts"] == 0 and k["minutes_read_7d"] == 0 and k["words_mastered"] == 0
    assert d["cwpm_trend"] == [] and d["accuracy_trend"] == [] and d["difficult_words"] == [] and d["recent_attempts"] == []
    assert d["error_mix"] == {"wrong": 0, "skipped": 0, "check": 0, "long_pauses": 0}
    assert len(d["activity_calendar"]) == 35 and all(x["attempts"] == 0 for x in d["activity_calendar"])
    assert len(d["next_steps_hi"]) == 2 and len(d["next_steps_en"]) == 2
    assert d["benchmark"] == {"grade_target_low": 45, "grade_target_high": 60,
                              "label_hi": "कक्षा 2 का लक्ष्य: 45–60 शब्द प्रति मिनट",
                              "label_en": "Class 2 goal: 45–60 words per minute"}


def test_kpi_windows_and_strong_score(child):
    s, c = child
    # previous week: 30, 34 → avg 32 ; this week: 40 (3 d ago), 44 (1 d ago), 48 (0.1 d ago) → avg 44
    _add(s, c.id, 12, cwpm=30)
    _add(s, c.id, 9, cwpm=34)
    _add(s, c.id, 40, cwpm=99)  # outside both windows and outside the 30-day trend
    _add(s, c.id, 3, cwpm=40, accuracy=0.9, duration=60)
    _add(s, c.id, 1, cwpm=44, accuracy=0.95, duration=30)
    _add(s, c.id, 0.1, cwpm=48, accuracy=1.0, duration=30, band="green", pauses=1,
         statuses=["correct"] * 7 + ["wrong", "skipped", "check"])
    d = dashboard.build_dashboard(s, c, "hi", now=NOW)
    k = d["kpis"]
    assert k["latest_cwpm"] == 48
    assert k["avg_cwpm_7d"] == 44
    assert k["change_vs_prev_7d"] == 12
    assert k["accuracy_7d"] == pytest.approx(0.95)
    assert k["total_attempts"] == 6
    assert k["minutes_read_7d"] == 2.0
    # 40*min(1,48/45) + 25*0.95 + 20*1 + 15*(3/7) = 40 + 23.75 + 20 + 6.43 = 90.18 → 90
    assert d["reading_health"]["score"] == 90
    assert d["reading_health"]["status"] == "strong"
    assert "12 शब्द प्रति मिनट ज़्यादा" in d["reading_health"]["summary_hi"]
    # error mix = last 7 days only: 3 attempts with 1 wrong each + the last one's wrong/skipped/check + 1 pause
    assert d["error_mix"] == {"wrong": 3, "skipped": 1, "check": 1, "long_pauses": 1}
    # trend: last 30 days oldest → newest (the 40-day-old one excluded)
    assert [p["cwpm"] for p in d["cwpm_trend"]] == [30, 34, 40, 44, 48]
    assert len(d["accuracy_trend"]) == 5 and d["cwpm_trend"][0]["date"].endswith("Z")
    # recent: newest first, max 5
    assert [r["cwpm"] for r in d["recent_attempts"]] == [48, 44, 40, 34, 30]
    assert d["recent_attempts"][0]["passage_preview"]
    cal = d["activity_calendar"]
    assert len(cal) == 35 and sum(x["attempts"] for x in cal) == 5
    assert cal[-1]["date"] == db._local_date(NOW).isoformat()
    assert cal[0]["date"] < cal[-1]["date"]


def test_declining_needs_support_is_kind(child):
    s, c = child
    _add(s, c.id, 10, cwpm=30, accuracy=0.6)
    _add(s, c.id, 2, cwpm=10, accuracy=0.4, band="red")
    d = dashboard.build_dashboard(s, c, "hi", now=NOW)
    # 40*(10/45) + 25*0.4 + 0 + 15/7 = 8.89 + 10 + 0 + 2.14 = 21.03 → 21
    assert d["reading_health"]["score"] == 21
    assert d["reading_health"]["status"] == "needs_support"
    assert "थोड़ी और मदद चाहिए" in d["reading_health"]["summary_hi"]
    assert d["kpis"]["change_vs_prev_7d"] == -20


def test_growing_and_accuracy_fallback(child):
    s, c = child
    # no attempts in the last 7 days: acc_7d KPI is null, score uses the latest accuracy
    _add(s, c.id, 10, cwpm=45, accuracy=0.8)
    d = dashboard.build_dashboard(s, c, "hi", now=NOW)
    assert d["kpis"]["accuracy_7d"] is None
    # 40 + 25*0.8 + 10 + 0 = 70 → strong boundary
    assert d["reading_health"]["score"] == 70
    assert d["reading_health"]["status"] == "strong"


def test_language_isolation_and_mastered(child):
    s, c = child
    _add(s, c.id, 1, cwpm=30, language="en", statuses=["wrong"] * 2 + ["correct"] * 8)
    d_hi = dashboard.build_dashboard(s, c, "hi", now=NOW)
    assert d_hi["kpis"]["total_attempts"] == 0
    d_en = dashboard.build_dashboard(s, c, "en", now=NOW)
    assert d_en["kpis"]["total_attempts"] == 1
    assert d_en["benchmark"]["grade_target_low"] == 30
    s.add(PracticeStat(child_id=c.id, language="en", word="w0", attempts=3, correct_count=3, correct_streak=3,
                       mastered_at=utcnow()))
    s.commit()
    d_en = dashboard.build_dashboard(s, c, "en", now=NOW)
    assert d_en["kpis"]["words_mastered"] == 1
    words = {w["word"]: w for w in d_en["difficult_words"]}
    assert words["w0"]["mastered"] is True and words["w1"]["mastered"] is False
    assert words["w0"]["times"] == 1


# ---- overview ----------------------------------------------------------------------------------

def test_overview(child, engine):
    s, c = child
    other = db.create_child(s, "अमन", 1, "tiger")
    _add(s, c.id, 3, cwpm=20, now=utcnow())
    _add(s, c.id, 1, cwpm=30, now=utcnow())
    o = dashboard.build_overview(s)
    rows = {r["id"]: r for r in o["children"]}
    assert rows[c.id]["last_cwpm"] == 30 and rows[c.id]["trend"] == "up"
    assert rows[c.id]["total_attempts"] == 2
    assert rows[c.id]["health_status"] in ("strong", "growing", "needs_support")
    assert isinstance(rows[c.id]["health_score"], int)
    assert rows[c.id]["last_active"].endswith("Z")
    assert rows[other.id] == {"id": other.id, "name": "अमन", "grade": 1, "avatar": "tiger", "reading_language": "hi",
                              "level": 1, "last_cwpm": None, "trend": "none", "health_status": None,
                              "health_score": None, "total_attempts": 0, "last_active": None}


# ---- HTTP --------------------------------------------------------------------------------------

def test_routes(client, engine):
    c = make_child(client)
    with Session(engine) as s:
        _add(s, c["id"], 0.01, now=utcnow(), cwpm=50)
    r = client.get(f"/api/children/{c['id']}/dashboard")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["language"] == "hi" and body["kpis"]["latest_cwpm"] == 50 and body["kpis"]["streak_days"] == 1
    assert client.get(f"/api/children/{c['id']}/dashboard?language=en").json()["language"] == "en"
    assert client.get(f"/api/children/{c['id']}/dashboard?language=xx").status_code == 422
    r = client.get("/api/children/9999/dashboard")
    assert r.status_code == 404 and r.json()["error"]["code"] == "child_not_found"
    o = client.get("/api/dashboard/overview")
    assert o.status_code == 200 and o.json()["children"][0]["id"] == c["id"]


def test_overview_empty(client):
    assert client.get("/api/dashboard/overview").json() == {"children": []}
