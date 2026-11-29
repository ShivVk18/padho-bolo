"""Parent dashboard + all-children overview (Agent 4, contracts/api.md v3).

Everything here is deterministic: no LLM, no randomness. Numbers come from stored
attempts (which were scored by ``app.scoring``).

Reading-health score (0..100, rounded half up)::

    score = 40 · min(1, latest_cwpm / grade_target_low)       # speed vs the class benchmark (capped)
          + 25 · accuracy_7d                                 # accuracy over the last 7 days (0..1)
          + 20 · trend                                       # 1 improving, 0.5 steady / not enough data, 0 declining
          + 15 · (days_active_last_7 / 7)                    # consistency

* ``trend``: average CWPM of the last 7 days vs the 7 days before. ≥ +2 → 1, ≤ −2 → 0, otherwise 0.5.
  If either week has no attempts → 0.5.
* ``accuracy_7d``: if the last 7 days have no attempts, the latest attempt's accuracy is used for the score
  (the KPI itself stays ``null``), so a short break is not punished twice (consistency already drops).
* Bands: ``≥ 70 strong``, ``40–69 growing``, ``< 40 needs_support``.
* A child with no attempts in this language gets score 0 and status ``growing`` (a fresh start, never
  "needs support"), with a kind "read your first story" summary.

Windows: "last 7 days" = (now − 7 d, now]; "previous 7 days" = (now − 14 d, now − 7 d].
Calendar days (activity calendar, days active, streak) use the server's local date, like ``app.db``.
"""
from __future__ import annotations

import math
from datetime import date, datetime, timedelta, timezone
from typing import Any, Optional

from sqlmodel import Session, col, select

from app import db, levels
from app.models import Attempt, Child, Passage, PracticeStat, WordStat, utcnow
from app.routes.common import iso_z

# language -> grade -> (target_low, target_high) in correct words per minute (Hindi NIPUN-aligned).
BENCHMARKS: dict[str, dict[int, tuple[int, int]]] = {
    "hi": {1: (25, 45), 2: (45, 60), 3: (60, 75)},
    "en": {1: (20, 40), 2: (30, 60), 3: (40, 80)},
}

W_SPEED, W_ACCURACY, W_TREND, W_CONSISTENCY = 40, 25, 20, 15
TREND_DELTA = 2  # CWPM difference between the two weeks that counts as a real change
STRONG_FROM, GROWING_FROM = 70, 40
CALENDAR_DAYS = 35
TREND_DAYS = 30
RECENT_N = 5
DIFFICULT_N = 8
PREVIEW_CHARS = 40


# ---- small helpers --------------------------------------------------------------------------------


def _naive_utc(now: Optional[datetime]) -> datetime:
    if now is None:
        return utcnow()
    if now.tzinfo is not None:
        return now.astimezone(timezone.utc).replace(tzinfo=None)
    return now


def _local_date(dt: datetime) -> date:
    return db._local_date(dt)


def _round(x: float) -> int:
    return int(math.floor(x + 0.5))


def benchmark(language: str, grade: int) -> tuple[int, int]:
    table = BENCHMARKS.get(language, BENCHMARKS["hi"])
    return table.get(int(grade), table[2])


def _attempts(session: Session, child_id: int, language: str, since: Optional[datetime] = None,
              until: Optional[datetime] = None) -> list[Attempt]:
    stmt = select(Attempt).where(Attempt.child_id == child_id, Attempt.language == language)
    if since is not None:
        stmt = stmt.where(Attempt.started_at > since)
    if until is not None:
        stmt = stmt.where(Attempt.started_at <= until)
    return list(session.exec(stmt.order_by(col(Attempt.started_at), col(Attempt.id))).all())


def _avg(values: list[float]) -> Optional[float]:
    return sum(values) / len(values) if values else None


def trend_factor(avg_7d: Optional[float], avg_prev_7d: Optional[float]) -> float:
    """1 improving, 0.5 steady / not enough data, 0 declining."""
    if avg_7d is None or avg_prev_7d is None:
        return 0.5
    diff = avg_7d - avg_prev_7d
    if diff >= TREND_DELTA:
        return 1.0
    if diff <= -TREND_DELTA:
        return 0.0
    return 0.5


def health_score(latest_cwpm: Optional[int], target_low: int, accuracy: Optional[float],
                 trend: float, days_active_7: int) -> int:
    """The documented formula (module docstring). Inputs that are None count as 0."""
    speed = min(1.0, (latest_cwpm or 0) / target_low) if target_low > 0 else 0.0
    acc = max(0.0, min(1.0, accuracy or 0.0))
    consistency = max(0, min(7, days_active_7)) / 7
    raw = W_SPEED * speed + W_ACCURACY * acc + W_TREND * trend + W_CONSISTENCY * consistency
    return max(0, min(100, _round(raw)))


def health_status(score: int) -> str:
    if score >= STRONG_FROM:
        return "strong"
    if score >= GROWING_FROM:
        return "growing"
    return "needs_support"


# ---- core numbers (shared by dashboard + overview) ----------------------------------------------


def _core(session: Session, child: Child, language: str, now: datetime) -> dict[str, Any]:
    week = _attempts(session, child.id, language, since=now - timedelta(days=7), until=now)
    prev = _attempts(session, child.id, language, since=now - timedelta(days=14), until=now - timedelta(days=7))
    last = db.last_attempt(session, child.id, language)
    avg_7d = _avg([a.cwpm for a in week])
    avg_prev = _avg([a.cwpm for a in prev])
    acc_7d = _avg([a.accuracy for a in week])
    days_active = len({_local_date(a.started_at) for a in week})
    low, high = benchmark(language, child.grade)
    trend = trend_factor(avg_7d, avg_prev)
    if last is None:
        score, status = 0, "growing"
    else:
        score = health_score(last.cwpm, low, acc_7d if acc_7d is not None else last.accuracy, trend, days_active)
        status = health_status(score)
    change = _round(avg_7d) - _round(avg_prev) if avg_7d is not None and avg_prev is not None else None
    return {
        "week": week, "last": last, "avg_7d": avg_7d, "avg_prev": avg_prev, "acc_7d": acc_7d,
        "days_active": days_active, "low": low, "high": high, "trend": trend,
        "score": score, "status": status, "change": change,
    }


# ---- wording (always kind) ------------------------------------------------------------------------

_STATUS_HI = {
    "strong": "{name} की पढ़ाई बहुत अच्छी चल रही है।",
    "growing": "{name} की पढ़ाई अच्छी चल रही है और आगे बढ़ रही है।",
    "needs_support": "{name} को थोड़ी और मदद चाहिए। रोज़ थोड़ा साथ में पढ़ें।",
}
_STATUS_EN = {
    "strong": "{name}'s reading is going really well.",
    "growing": "{name}'s reading is going well and growing.",
    "needs_support": "{name} needs a little more help. Read together a little every day.",
}


def _summary(name: str, core: dict[str, Any]) -> tuple[str, str]:
    if core["last"] is None:
        return (f"{name} ने अभी कोई कहानी नहीं पढ़ी। आज पहली कहानी पढ़ें!",
                f"{name} has not read a story yet. Read the first story today!")
    hi = _STATUS_HI[core["status"]].format(name=name)
    en = _STATUS_EN[core["status"]].format(name=name)
    change = core["change"]
    if change is not None and change > 0:
        hi += f" इस हफ़्ते {change} शब्द प्रति मिनट ज़्यादा।"
        en += f" {change} more words per minute this week."
    elif change is not None and change < 0:
        hi += " रोज़ थोड़ा पढ़ने से रफ़्तार फिर बढ़ेगी।"
        en += " Reading a little every day will bring the speed back up."
    elif change == 0:
        hi += " इस हफ़्ते रफ़्तार एक जैसी रही।"
        en += " Speed stayed the same this week."
    elif not core["week"]:
        hi += " इस हफ़्ते फिर से पढ़ना शुरू करें।"
        en += " Start reading again this week."
    return hi, en


def _next_steps(core: dict[str, Any], words: list[str]) -> tuple[list[str], list[str]]:
    if core["last"] is None:
        return (["पहली कहानी पढ़ें — बस एक मिनट लगेगा।", "बच्चे के पास बैठें और हर कोशिश पर शाबाशी दें।"],
                ["Read the first story — it takes just one minute.", "Sit with your child and praise every try."])
    if words:
        quoted = ", ".join(f"'{w}'" for w in words[:2])
        first = (f"{quoted} शब्दों का अभ्यास करें।", f"Practise the words {quoted}.")
    else:
        first = ("रोज़ एक नई कहानी पढ़ें।", "Read a new story every day.")
    acc = core["acc_7d"] if core["acc_7d"] is not None else core["last"].accuracy
    if core["days_active"] < 4:
        second = ("हर दिन 5 मिनट साथ बैठकर पढ़ें।", "Read together for 5 minutes every day.")
    elif acc < 0.9:
        second = ("धीरे-धीरे, हर शब्द ध्यान से पढ़ें।", "Read slowly and carefully, word by word.")
    elif core["last"].cwpm < core["low"]:
        second = ("एक ही कहानी दो बार पढ़ें, रफ़्तार बढ़ेगी।", "Read the same story twice to build speed.")
    else:
        second = ("थोड़ी लंबी कहानी आज़माएँ।", "Try a slightly longer story.")
    return [first[0], second[0]], [first[1], second[1]]


# ---- public API -----------------------------------------------------------------------------------


def _difficult_words(session: Session, child_id: int, language: str) -> list[dict[str, Any]]:
    total = col(WordStat.wrong_count) + col(WordStat.check_count) + col(WordStat.skipped_count)
    rows = session.exec(
        select(WordStat).where(WordStat.child_id == child_id, WordStat.language == language, total > 0)
        .order_by(total.desc(), col(WordStat.last_seen).desc(), col(WordStat.word)).limit(DIFFICULT_N)
    ).all()
    mastered = _mastered_words(session, child_id, language)
    return [{"word": r.word, "times": r.wrong_count + r.check_count + r.skipped_count, "mastered": r.word in mastered}
            for r in rows]


def _mastered_words(session: Session, child_id: int, language: str) -> set[str]:
    rows = session.exec(select(PracticeStat.word).where(
        PracticeStat.child_id == child_id, PracticeStat.language == language,
        col(PracticeStat.mastered_at).is_not(None))).all()
    return set(rows)


def _preview(text: str) -> str:
    text = " ".join(text.split())
    return text if len(text) <= PREVIEW_CHARS else text[:PREVIEW_CHARS].rstrip() + "…"


def build_dashboard(session: Session, child: Child, language: str, now: Optional[datetime] = None) -> dict[str, Any]:
    """DashboardData — contracts/types.ts."""
    now = _naive_utc(now)
    core = _core(session, child, language, now)
    info = levels.level_info(session, child, language)
    week: list[Attempt] = core["week"]
    today = _local_date(now)

    total_attempts = len(_attempts(session, child.id, language))
    trend_rows = _attempts(session, child.id, language, since=now - timedelta(days=TREND_DAYS), until=now)

    error_mix = {"wrong": 0, "skipped": 0, "check": 0, "long_pauses": 0}
    for a in week:
        for wr in a.word_results or []:
            s = wr.get("status")
            if s in ("wrong", "skipped", "check"):
                error_mix[s] += 1
        error_mix["long_pauses"] += len(a.long_pauses or [])

    per_day: dict[date, int] = {}
    for a in _attempts(session, child.id, language, since=now - timedelta(days=CALENDAR_DAYS + 1), until=now):
        d = _local_date(a.started_at)
        per_day[d] = per_day.get(d, 0) + 1
    calendar = [{"date": (today - timedelta(days=i)).isoformat(), "attempts": per_day.get(today - timedelta(days=i), 0)}
                for i in range(CALENDAR_DAYS - 1, -1, -1)]

    recent = list(reversed(db.recent_attempts(session, child.id, n=RECENT_N, language=language)))
    passages = {p.id: p for p in session.exec(
        select(Passage).where(col(Passage.id).in_([a.passage_id for a in recent] or [-1]))).all()}

    difficult = _difficult_words(session, child.id, language)
    summary_hi, summary_en = _summary(child.name, core)
    steps_hi, steps_en = _next_steps(core, [d["word"] for d in difficult if not d["mastered"]])
    low, high = core["low"], core["high"]
    grade = int(child.grade)

    return {
        "language": language,
        "child": {"id": child.id, "name": child.name, "grade": grade, "avatar": child.avatar,
                  "level": int(info["level"]), "progress_to_next": float(info["progress_to_next"])},
        "reading_health": {"status": core["status"], "score": core["score"],
                           "summary_hi": summary_hi, "summary_en": summary_en},
        "kpis": {
            "latest_cwpm": core["last"].cwpm if core["last"] is not None else None,
            "avg_cwpm_7d": _round(core["avg_7d"]) if core["avg_7d"] is not None else None,
            "change_vs_prev_7d": core["change"],
            "accuracy_7d": round(core["acc_7d"], 3) if core["acc_7d"] is not None else None,
            "streak_days": db.streak_days(session, child.id, today=today),
            "total_attempts": total_attempts,
            "minutes_read_7d": round(sum(a.duration_sec for a in week) / 60, 1),
            "words_mastered": len(_mastered_words(session, child.id, language)),
        },
        "cwpm_trend": [{"date": iso_z(a.started_at), "cwpm": a.cwpm, "band": a.band} for a in trend_rows],
        "accuracy_trend": [{"date": iso_z(a.started_at), "accuracy": a.accuracy} for a in trend_rows],
        "benchmark": {"grade_target_low": low, "grade_target_high": high,
                      "label_hi": f"कक्षा {grade} का लक्ष्य: {low}–{high} शब्द प्रति मिनट",
                      "label_en": f"Class {grade} goal: {low}–{high} words per minute"},
        "difficult_words": difficult,
        "error_mix": error_mix,
        "activity_calendar": calendar,
        "recent_attempts": [
            {"attempt_id": a.id, "date": iso_z(a.started_at),
             "passage_preview": _preview(passages[a.passage_id].text) if a.passage_id in passages else "",
             "cwpm": a.cwpm, "accuracy": a.accuracy, "band": a.band}
            for a in recent
        ],
        "next_steps_hi": steps_hi,
        "next_steps_en": steps_en,
    }


def _overview_trend(session: Session, child: Child, language: str, core: dict[str, Any]) -> str:
    """Week vs previous week if both have data; otherwise the last two attempts; "none" if < 2 attempts."""
    if core["avg_7d"] is not None and core["avg_prev"] is not None:
        diff = core["avg_7d"] - core["avg_prev"]
    else:
        last_two = db.recent_attempts(session, child.id, n=2, language=language)
        if len(last_two) < 2:
            return "none"
        diff = last_two[1].cwpm - last_two[0].cwpm
    if diff >= TREND_DELTA:
        return "up"
    if diff <= -TREND_DELTA:
        return "down"
    return "steady"


def build_overview(session: Session, now: Optional[datetime] = None, user_id: Optional[int] = None) -> dict[str, Any]:
    """Overview — contracts/types.ts. Each child in their own reading language."""
    now = _naive_utc(now)
    out = []
    for child in db.list_children(session):
        if user_id is not None and child.user_id != user_id:  # v4: only this parent's children
            continue
        language = child.reading_language or "hi"
        core = _core(session, child, language, now)
        last: Optional[Attempt] = core["last"]
        out.append({
            "id": child.id, "name": child.name, "grade": int(child.grade), "avatar": child.avatar,
            "reading_language": language,
            "level": levels.get_level(session, child.id, language),
            "last_cwpm": last.cwpm if last is not None else None,
            "trend": _overview_trend(session, child, language, core),
            "health_status": core["status"] if last is not None else None,
            "health_score": core["score"] if last is not None else None,
            "total_attempts": len(_attempts(session, child.id, language)),
            "last_active": iso_z(last.started_at) if last is not None else None,
        })
    return {"children": out}
