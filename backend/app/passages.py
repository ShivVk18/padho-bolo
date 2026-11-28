"""Choosing the next passage for a child (Agent 2).

1. If the optional LLM is available AND the child has >= 3 recurring difficult
   words, ask it for a NEW ORIGINAL story at grade length that uses up to 3 of
   them. The story is validated strictly; valid stories are stored with
   source="generated".
2. Otherwise rotate the grade's seed passages round-robin by id, never repeating
   the child's last passage when an alternative exists.

Blocking (DB + HTTP): call from a sync route / worker thread.
"""
from __future__ import annotations

import logging
import re

from app import db, feedback
from app.scoring import normalise_word, tokenise

log = logging.getLogger("padho.passages")

# Inclusive word-count ranges per grade (same as the seed passages).
GRADE_WORDS: dict[int, tuple[int, int]] = {1: (20, 30), 2: (40, 50), 3: (60, 70)}
MIN_DIFFICULT_FOR_GENERATION = 3
MAX_TARGET_WORDS = 3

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
BLOCKLIST: frozenset[str] = frozenset(normalise_word(w) for w in _BLOCKLIST_RAW)


# ---------------------------------------------------------------------------
# Generation
# ---------------------------------------------------------------------------

def clean_story(text: str) -> str:
    t = feedback.clean_llm_text(text)
    t = t.replace(".", "।").replace("|", "।")
    t = re.sub(r"\s+([।,?!])", r"\1", t)
    return re.sub(r"\s+", " ", t).strip()


def validate_story(text: str, grade: int, targets: list[str]) -> bool:
    if not text or not _ALLOWED.match(text):
        return False
    tokens = tokenise(text)
    lo, hi = GRADE_WORDS.get(grade, GRADE_WORDS[2])
    if not lo <= len(tokens) <= hi:
        return False
    keys = {normalise_word(t) for t in tokens}
    if keys & BLOCKLIST:
        return False
    return all(normalise_word(w) in keys for w in targets)


def _story_prompt(grade: int, targets: list[str]) -> str:
    lo, hi = GRADE_WORDS.get(grade, GRADE_WORDS[2])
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


def generate_story(grade: int, difficult_words: list[str]) -> str | None:
    targets = [w for w in difficult_words if _DEVANAGARI_WORD.match(w or "")][:MAX_TARGET_WORDS]
    if not targets:
        return None
    raw = feedback.ollama_generate(_story_prompt(grade, targets), temperature=0.7, num_predict=400)
    if raw is None:
        return None
    story = clean_story(raw)
    if validate_story(story, grade, targets):
        return story
    log.info("Generated story rejected by validation; using seed passage")
    return None


# ---------------------------------------------------------------------------
# Rotation
# ---------------------------------------------------------------------------

def rotate_seed(session, grade: int, last_id: int | None):
    seeds = sorted(db.list_passages(session, grade, source="seed"), key=lambda p: p.id)
    if not seeds:
        seeds = sorted(db.list_passages(session, grade), key=lambda p: p.id)
    if not seeds:
        return None
    if last_id is None:
        return seeds[0]
    for p in seeds:
        if p.id > last_id:
            return p
    return seeds[0]  # wrap around (equals last only when it is the only passage)


def next_passage(session, child):
    """Return the Passage the child should read next."""
    grade = int(child.grade)
    try:
        if feedback.llm_available():
            words = db.top_difficult_words(session, child.id, n=5)
            if len(words) >= MIN_DIFFICULT_FOR_GENERATION:
                story = generate_story(grade, words)
                if story:
                    return db.create_passage(session, grade, story, source="generated")
    except Exception:  # noqa: BLE001 — generation is a bonus; never break the flow
        log.exception("Story generation failed; falling back to seed rotation")
    return rotate_seed(session, grade, db.last_passage_id(session, child.id))
