"""Practice of difficult words (Agent 3).

Rules (contracts/api.md "Learning-loop rules"):
- practice_words: from the child's attempts in the last 14 days (that language) count, per display
  word, the wrong + check + skipped statuses plus long-pause ``before_word``s. Up to 5 with the highest
  count (ties: most recent first), excluding mastered words. ``reason`` = the category with the most
  occurrences (ties: wrong > skipped > check > pause).
- check_word: deterministic comparison of the recognised words with the target (normalised exact match,
  or char edit distance ≤ 1 when the target has ≥ 5 characters), then PracticeStat bookkeeping.
  Mastered = 3 correct practice attempts in a row (a wrong attempt resets the streak).
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from sqlmodel import Session, col, select

from app.models import Attempt, Child, PracticeStat, utcnow
from app.scoring import _char_distance, normalise_word, phonetic_key, tokenise

WINDOW_DAYS = 14
MAX_WORDS = 5
MASTERY_STREAK = 3
FUZZY_MIN_CHARS = 5
MAX_WORD_CHARS = 40
REASON_ORDER = ("wrong", "skipped", "check", "pause")  # tie-break priority

CORRECT_HI = "शाबाश! '{word}' बिल्कुल सही।"
CORRECT_EN = "Well done! '{word}' is exactly right."
WRONG_HI = "लगभग! फिर से सुनो और बोलो।"
WRONG_EN = "Almost! Listen again and say it."


def _naive(dt: Optional[datetime]) -> datetime:
    if dt is None:
        return utcnow()
    return dt.astimezone(timezone.utc).replace(tzinfo=None) if dt.tzinfo is not None else dt


def clean_word(word: Optional[str]) -> Optional[str]:
    """The single display token of a practice word, or None if it is empty / too long / several words."""
    if word is None:
        return None
    w = word.strip()
    if not w or len(w) > MAX_WORD_CHARS:
        return None
    toks = tokenise(w)
    return toks[0] if len(toks) == 1 else None


def mastered_keys(session: Session, child_id: int, language: str) -> set[str]:
    stmt = select(PracticeStat.word).where(
        PracticeStat.child_id == child_id, PracticeStat.language == language,
        col(PracticeStat.mastered_at).is_not(None),
    )
    return {normalise_word(w) for w in session.exec(stmt).all()}


def practice_words(session: Session, child_id: int, language: str, now: Optional[datetime] = None) -> list[dict[str, Any]]:
    """Up to 5 {"word","reason","times"} — see contracts/api.md."""
    end = _naive(now)
    start = end - timedelta(days=WINDOW_DAYS)
    stmt = (
        select(Attempt)
        .where(Attempt.child_id == child_id, Attempt.language == language,
               Attempt.started_at > start, Attempt.started_at <= end)
        .order_by(col(Attempt.started_at), col(Attempt.id))
    )
    counts: dict[str, dict[str, int]] = {}
    last_seen: dict[str, tuple[datetime, int]] = {}
    for a in session.exec(stmt).all():
        seen_here: list[tuple[str, str]] = []
        for wr in a.word_results or []:
            status = wr.get("status")
            if status in ("wrong", "check", "skipped") and wr.get("word"):
                seen_here.append((wr["word"], status))
        for lp in a.long_pauses or []:
            if lp.get("before_word"):
                seen_here.append((lp["before_word"], "pause"))
        for word, reason in seen_here:
            c = counts.setdefault(word, {r: 0 for r in REASON_ORDER})
            c[reason] += 1
            last_seen[word] = (a.started_at, a.id or 0)  # rows are oldest → newest

    mastered = mastered_keys(session, child_id, language)
    rows = []
    for word, c in counts.items():
        if normalise_word(word) in mastered:
            continue
        reason = max(REASON_ORDER, key=lambda r: (c[r], -REASON_ORDER.index(r)))
        rows.append({"word": word, "reason": reason, "times": sum(c.values())})
    rows.sort(key=lambda r: (-r["times"], -last_seen[r["word"]][0].timestamp(), -last_seen[r["word"]][1], r["word"]))
    return rows[:MAX_WORDS]


def is_match(target: str, heard_token: str) -> bool:
    t, h = normalise_word(target), normalise_word(heard_token)
    if not t or not h:
        return False
    if t == h or phonetic_key(target) == phonetic_key(heard_token):  # sound-alike (spec §1b)
        return True
    return len(t) >= FUZZY_MIN_CHARS and _char_distance(t, h) <= 1


def practice_feedback(word: str, correct: bool) -> tuple[str, str]:
    """Template feedback (hi, en). Deterministic; no LLM for a one-word drill."""
    if correct:
        return CORRECT_HI.format(word=word), CORRECT_EN.format(word=word)
    return WRONG_HI, WRONG_EN


def check_word(session: Session, child: Child, word: str, recognised: list[dict], language: str) -> dict[str, Any]:
    """Compare recognised words to the target, update PracticeStat, return PracticeResult."""
    target = clean_word(word) or (word or "").strip()
    heard_tokens = [t for r in recognised for t in tokenise(str(r.get("word", "")))]
    heard = " ".join(heard_tokens)
    correct = any(is_match(target, h) for h in heard_tokens)

    stat = session.get(PracticeStat, (child.id, language, target))
    if stat is None:
        stat = PracticeStat(child_id=child.id, language=language, word=target)
    now = utcnow()
    stat.attempts += 1
    if correct:
        stat.correct_count += 1
        stat.correct_streak += 1
        if stat.correct_streak >= MASTERY_STREAK and stat.mastered_at is None:
            stat.mastered_at = now
    else:
        stat.correct_streak = 0
    stat.last_heard = heard
    stat.last_practiced = now
    session.add(stat)
    session.commit()
    session.refresh(stat)

    text_hi, text_en = practice_feedback(target, correct)
    return {
        "word": target,
        "heard": heard,
        "correct": correct,
        "feedback_text_hi": text_hi,
        "feedback_text_en": text_en,
        "attempts": stat.attempts,
        "correct_streak": stat.correct_streak,
        "mastered": stat.mastered_at is not None,
    }
