"""Choosing the next passage for a child (Agent 3, v3 learning loop).

Rules (contracts/api.md "Learning-loop rules" → Passage selection), per reading language:

1. The pool is the passages at the child's grade and current level (if that level has
   none, the nearest level, ties → the easier one). Imported passages are never offered.
2. If the child has practice words (app.practice.practice_words):
   a. an existing *generated* passage in the pool that contains a practice word and that
      the child has never read is reused (so repeated calls don't regenerate);
   b. else, if the optional LLM is available, a NEW ORIGINAL story is generated at the
      level's length (``LEVEL_WORDS``) using up to 3 practice words, strictly validated,
      and stored with source="generated" and the level;
   c. else the seed passage containing the most practice words is preferred.
3. Otherwise rotate the pool's seeds round-robin by id.
Never one of the last 2 passages read in that language when the pool allows it.

Blocking (DB + HTTP): call from a sync route / worker thread.
"""
from __future__ import annotations

import logging
import re

from sqlmodel import col, select

from app import db, feedback, levels, practice
from app.models import Attempt, Passage
from app.scoring import normalise_word, tokenise

log = logging.getLogger("padho.passages")

# Inclusive word-count ranges per grade (v2; used when no level is given).
GRADE_WORDS: dict[int, tuple[int, int]] = {1: (20, 30), 2: (40, 50), 3: (60, 70)}
# v3: inclusive word-count ranges per (grade, level). Seeds and generated stories follow these.
LEVEL_WORDS: dict[int, dict[int, tuple[int, int]]] = {
    1: {1: (12, 18), 2: (16, 22), 3: (20, 26), 4: (24, 30), 5: (28, 36)},
    2: {1: (30, 38), 2: (35, 42), 3: (40, 46), 4: (44, 50), 5: (48, 56)},
    3: {1: (50, 58), 2: (55, 62), 3: (60, 66), 4: (63, 70), 5: (66, 78)},
}
MIN_PRACTICE_FOR_GENERATION = 1
MAX_TARGET_WORDS = 3
AVOID_LAST_N = 2


def word_range(grade: int, level: int | None = None) -> tuple[int, int]:
    """Inclusive word-count range for a grade (and level, if given)."""
    if level is None:
        return GRADE_WORDS.get(grade, GRADE_WORDS[2])
    table = LEVEL_WORDS.get(grade, LEVEL_WORDS[2])
    return table.get(max(1, min(levels.MAX_LEVEL, int(level))), table[1])

_ALLOWED = re.compile(r"^[ऀ-ॣ०-ॿ\s।,?!]+$")  # Devanagari (no ॥ / ।-variants) + basic punctuation
_DEVANAGARI_WORD = re.compile(r"^[ऀ-ॣ०-ॿ]+$")

# Whole-word (normalised) blocklist of content unsuitable for young children.
_BLOCKLIST_RAW = [
    "मार", "मारा", "मारी", "मारे", "मारो", "मारना", "मर", "मरा", "मरी", "मरे", "मरना", "मौत", "मृत्यु",
    "हत्या", "खून", "ख़ून", "लाश", "बंदूक", "गोली", "चाकू", "तलवार", "बम", "युद्ध", "लड़ाई",
    "शराब", "दारू", "सिगरेट", "बीड़ी", "तंबाकू", "नशा", "ज़हर", "जहर", "गाली", "पिटाई", "चोट",
    "भूत", "डरावना", "डरावनी", "चुड़ैल", "खूनी", "अपहरण", "चोरी", "चोर", "आत्महत्या", "बलात्कार",
    "मूर्ख", "बेवकूफ़", "पागल", "गंदा", "कमीना",
]
_BLOCKLIST_EN_RAW = [
    "kill", "killed", "kills", "killing", "dead", "death", "die", "died", "dies", "murder", "blood", "bloody",
    "gun", "guns", "shoot", "shot", "knife", "sword", "bomb", "war", "fight", "fighting", "hit", "beat",
    "alcohol", "beer", "wine", "drunk", "cigarette", "smoke", "smoking", "drug", "drugs", "poison",
    "ghost", "ghosts", "scary", "witch", "kidnap", "steal", "stole", "thief", "suicide",
    "stupid", "idiot", "dumb", "ugly", "hate", "damn", "hell",
]
BLOCKLIST: frozenset[str] = frozenset(normalise_word(w) for w in _BLOCKLIST_RAW + _BLOCKLIST_EN_RAW)

_ALLOWED_EN = re.compile(r"^[A-Za-z\s.,?!'’]+$")  # Latin letters + basic punctuation only
_LATIN_WORD = re.compile(r"^[A-Za-z][A-Za-z'’]*$")


# ---------------------------------------------------------------------------
# Generation
# ---------------------------------------------------------------------------

def clean_story(text: str, language: str = "hi") -> str:
    t = feedback.clean_llm_text(text)
    if language == "en":
        t = re.sub(r"\s+([.,?!])", r"\1", t)
        return re.sub(r"\s+", " ", t).strip()
    t = t.replace(".", "।").replace("|", "।")
    t = re.sub(r"\s+([।,?!])", r"\1", t)
    return re.sub(r"\s+", " ", t).strip()


def validate_story(text: str, grade: int, targets: list[str], language: str = "hi",
                   level: int | None = None) -> bool:
    allowed = _ALLOWED_EN if language == "en" else _ALLOWED
    if not text or not allowed.match(text):
        return False
    tokens = tokenise(text)
    lo, hi = word_range(grade, level)
    if not lo <= len(tokens) <= hi:
        return False
    keys = {normalise_word(t) for t in tokens}
    if keys & BLOCKLIST:
        return False
    return all(normalise_word(w) in keys for w in targets)


def _story_prompt(grade: int, targets: list[str], language: str = "hi", level: int | None = None) -> str:
    lo, hi = word_range(grade, level)
    if language == "en":
        return (
            f"Write a NEW, ORIGINAL, very simple English story for a Class {grade} child in India "
            "who is learning English as a second language.\n"
            f"- Length: between {lo} and {hi} words (aim for {(lo + hi) // 2}).\n"
            f"- It MUST use each of these exact words at least once: {', '.join(targets)}\n"
            "- English letters only. No numbers, no title, no quotes, no lists, no Hindi.\n"
            "- Use only these punctuation marks: . , ? ! and apostrophes in words like it's\n"
            "- Short sentences, everyday words, Indian names and settings (home, market, school, "
            "farm, train, festival), a happy and kind story. Nothing scary or violent.\n"
            "- Output only the story text."
        )
    return (
        f"Write a NEW, ORIGINAL, very simple Hindi story for a Class {grade} child in India.\n"
        f"- Length: between {lo} and {hi} words (aim for {(lo + hi) // 2}).\n"
        f"- It MUST use each of these exact words at least once: {', '.join(targets)}\n"
        "- Devanagari script only. No English, no numbers, no title, no quotes, no lists.\n"
        "- Use only these punctuation marks: । , ? !\n"
        "- Short sentences, everyday words, a happy and kind story about family, animals, "
        "school, food or nature. Nothing scary or violent.\n"
        "- Output only the story text."
    )


def generate_story(grade: int, difficult_words: list[str], language: str = "hi",
                   level: int | None = None) -> str | None:
    word_re = _LATIN_WORD if language == "en" else _DEVANAGARI_WORD
    targets = [w for w in difficult_words if word_re.match(w or "")][:MAX_TARGET_WORDS]
    if not targets:
        return None
    raw = feedback.ollama_generate(_story_prompt(grade, targets, language, level), temperature=0.7, num_predict=400)
    if raw is None:
        return None
    story = clean_story(raw, language)
    if validate_story(story, grade, targets, language, level):
        return story
    log.info("Generated story rejected by validation; using seed passage")
    return None


# ---------------------------------------------------------------------------
# Selection
# ---------------------------------------------------------------------------

def recent_passage_ids(session, child_id: int, language: str, n: int = AVOID_LAST_N) -> list[int]:
    """Passage ids of the child's last ``n`` attempts in ``language``, newest first."""
    stmt = (
        select(Attempt.passage_id)
        .where(Attempt.child_id == child_id, Attempt.language == language)
        .order_by(col(Attempt.started_at).desc(), col(Attempt.id).desc())
        .limit(n)
    )
    return list(session.exec(stmt).all())


def _read_ids(session, child_id: int, language: str) -> set[int]:
    stmt = select(Attempt.passage_id).where(Attempt.child_id == child_id, Attempt.language == language)
    return set(session.exec(stmt).all())


def level_pool(session, grade: int, level: int, language: str = "hi") -> list[Passage]:
    """Passages (seed + generated) at ``grade`` and the level nearest to ``level``, by id."""
    rows = [p for p in db.list_passages(session, grade, language=language) if p.source != "imported"]
    if not rows:
        return []
    have = {int(p.level or 1) for p in rows}
    best = min(have, key=lambda lv: (abs(lv - level), lv))
    return [p for p in rows if int(p.level or 1) == best]


def _contains(p: Passage, keys: set[str]) -> int:
    return len({normalise_word(t) for t in tokenise(p.text)} & keys)


def _round_robin(cands: list[Passage], last_id: int | None) -> Passage:
    cands = sorted(cands, key=lambda p: p.id)
    if last_id is not None:
        for p in cands:
            if p.id > last_id:
                return p
    return cands[0]


def _avoiding_recent(pool: list[Passage], recent: list[int]) -> list[Passage]:
    """Drop the last 2 read passages; relax to only the last one, then to nothing."""
    for k in range(len(recent), -1, -1):
        cands = [p for p in pool if p.id not in set(recent[:k])]
        if cands:
            return cands
    return pool


def rotate_seed(session, grade: int, last_id: int | None, language: str = "hi",
                level: int = 1, recent: list[int] | None = None):
    """Round-robin by id over the level pool's seeds, never one of ``recent`` if avoidable."""
    pool = level_pool(session, grade, level, language)
    seeds = [p for p in pool if p.source == "seed"] or pool
    if not seeds:
        seeds = sorted(db.list_passages(session, grade, language=language), key=lambda p: p.id)
    if not seeds:
        return None
    recent = list(recent) if recent is not None else ([last_id] if last_id is not None else [])
    return _round_robin(_avoiding_recent(seeds, recent), last_id)


def next_passage(session, child, language: str | None = None):
    """Return the Passage the child should read next, in ``language`` (default: child's reading language)."""
    grade = int(child.grade)
    lang = language or getattr(child, "reading_language", None) or "hi"
    level = levels.get_level(session, child.id, lang)
    recent = recent_passage_ids(session, child.id, lang)
    last_id = recent[0] if recent else None
    pool = level_pool(session, grade, level, lang)

    words = [w["word"] for w in practice.practice_words(session, child.id, lang)]
    keys = {normalise_word(w) for w in words}
    if len(words) >= MIN_PRACTICE_FOR_GENERATION and pool:
        read = _read_ids(session, child.id, lang)
        fresh = [p for p in pool if p.source == "generated" and p.id not in read and _contains(p, keys)]
        if fresh:
            return sorted(fresh, key=lambda p: p.id)[0]
        try:
            if feedback.llm_available():
                story = generate_story(grade, words, lang, level)
                if story:
                    return db.create_passage(session, grade, story, source="generated", language=lang, level=level)
        except Exception:  # noqa: BLE001 — generation is a bonus; never break the flow
            log.exception("Story generation failed; falling back to seed selection")
        seeds = _avoiding_recent([p for p in pool if p.source == "seed"], recent)
        scored = [(p, _contains(p, keys)) for p in seeds]
        best = max((n for _, n in scored), default=0)
        if best > 0:
            return _round_robin([p for p, n in scored if n == best], last_id)
    return rotate_seed(session, grade, last_id, lang, level=level, recent=recent)
