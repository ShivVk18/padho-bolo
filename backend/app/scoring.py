"""Deterministic oral-reading-fluency scorer (contracts/scoring-spec.md v2: Hindi + English).

Pure functions, stdlib only. Mirrored exactly by frontend/src/lib/scoring.ts.
An LLM never computes or alters anything here.
"""
from __future__ import annotations

import math
import re
import unicodedata
from typing import Any, Literal, Optional, TypedDict

__all__ = ["BANDS", "normalise_word", "phonetic_key", "tokenise", "score", "band_for"]

# language -> grade -> (yellow_from, green_from). One table per language (spec §8).
# English thresholds are conservative starting points for Indian ESL learners (configuration).
BANDS: dict[str, dict[int, tuple[int, int]]] = {
    "hi": {1: (25, 45), 2: (25, 45), 3: (25, 45)},
    "en": {1: (20, 40), 2: (30, 60), 3: (40, 80)},
}

PAUSE_THRESHOLD_SEC = 3.0
MIN_EFFECTIVE_DURATION_SEC = 3.0
LOW_PROB_THRESHOLD = 0.5
MAX_DIFFICULT_WORDS = 5

# Apostrophes are NOT punctuation: "can't" stays one word (spec §2).
_PUNCTUATION = "।॥,.?!\";:-–—()[]“”…"
_APOSTROPHES = "'\u2019\u2018\u02bc"
_PUNCT_RE = re.compile("[" + re.escape(_PUNCTUATION) + "]")

_Op = Literal["diag", "skip", "ins"]


class _Rec(TypedDict):
    heard: str
    key: str
    ph: str
    start: float
    end: float
    prob: Optional[float]


def normalise_word(s: str) -> str:
    """Normalise a token for comparison (spec §1)."""
    s = unicodedata.normalize("NFC", s)
    s = s.replace("़", "")
    s = s.replace("ँ", "ं")
    s = s.replace("‍", "").replace("‌", "")
    for a in _APOSTROPHES:
        s = s.replace(a, "")
    return s.lower()


# Spec §1b — speech recognisers confuse these Hindi sounds/spellings even for a perfect reader
# (measured: Whisper small on clean Hindi speech marked ~1/3 of correctly read words wrong).
_FLAP = {"\u0921\u093c": "र", "\u0922\u093c": "र", "\u095c": "र", "\u095d": "र"}  # ड़ ढ़ → र
_DROP = "\u0902\u0903\u094d"  # anusvara, visarga, virama (halant)
# A nasal + halant before a stop (क…भ) is the same sound as the anusvara: सुन्दर ≈ सुंदर, पम्प ≈ पंप.
_NASAL_CONJ = re.compile("[ङञणनम]\u094d(?=[\u0915-\u092d])")
_PHONETIC = str.maketrans({
    # aspirated → plain
    "ख": "क", "घ": "ग", "छ": "च", "झ": "ज", "ठ": "ट", "ढ": "ड", "थ": "त", "ध": "द", "फ": "प", "भ": "ब",
})
_PHONETIC2 = str.maketrans({
    # retroflex → dental; sibilants; व/ब
    "ट": "त", "ड": "द", "ण": "न", "श": "स", "ष": "स", "व": "ब",
    # long → short vowel signs; ai/au → e/o
    "ी": "ि", "ू": "ु", "ै": "े", "ौ": "ो",
    # independent vowels; इ / ए after a consonant are heard as य
    "ई": "य", "इ": "य", "ए": "य", "ऐ": "य", "ऊ": "उ", "औ": "ओ",
})


def phonetic_key(s: str) -> str:
    """Sound-alike key for matching (spec §1b). Latin text is unchanged apart from normalise_word."""
    t = unicodedata.normalize("NFC", s)
    for k, v in _FLAP.items():
        t = t.replace(k, v)
    t = normalise_word(t)
    t = _NASAL_CONJ.sub("", t)  # सुन्दर ≈ सुंदर: a nasal + halant before a consonant is the anusvara
    t = "".join(ch for ch in t if ch not in _DROP)
    t = t.translate(_PHONETIC).translate(_PHONETIC2)
    out: list[str] = []
    for ch in t:  # collapse geminates / repeated letters (अच्छी → अची)
        if not out or out[-1] != ch:
            out.append(ch)
    return "".join(out)


def tokenise(text: str) -> list[str]:
    """Split text into word tokens, punctuation removed (spec §2).

    Edge apostrophes (quote marks) are stripped; inner ones are kept for display.
    """
    out: list[str] = []
    for t in _PUNCT_RE.sub(" ", text).split():
        t = t.strip(_APOSTROPHES)
        if t:
            out.append(t)
    return out


def _round_half_up(x: float, decimals: int) -> float:
    f = 10**decimals
    return math.floor(x * f + 0.5) / f


def _char_distance(a: str, b: str) -> int:
    """Levenshtein distance in Unicode code points."""
    prev = list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        cur = [i] + [0] * len(b)
        for j in range(1, len(b) + 1):
            cost = 0 if a[i - 1] == b[j - 1] else 1
            cur[j] = min(prev[j - 1] + cost, prev[j] + 1, cur[j - 1] + 1)
        prev = cur
    return prev[len(b)]


def band_for(cwpm: int, grade: int = 2, language: str = "hi") -> str:
    table = BANDS.get(language, BANDS["hi"])
    lo, hi = table.get(grade, table[2])
    if cwpm < lo:
        return "red"
    if cwpm < hi:
        return "yellow"
    return "green"


def _align(e: list[str], r: list[str]) -> list[tuple[_Op, int, int]]:
    """Word-level Levenshtein alignment; returns ops in forward order (spec §3)."""
    n, m = len(e), len(r)
    d = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n + 1):
        d[i][0] = i
    for j in range(m + 1):
        d[0][j] = j
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            cost = 0 if e[i - 1] == r[j - 1] else 1
            d[i][j] = min(d[i - 1][j - 1] + cost, d[i - 1][j] + 1, d[i][j - 1] + 1)

    ops: list[tuple[_Op, int, int]] = []
    i, j = n, m
    while i > 0 or j > 0:
        if i > 0 and j > 0:
            cost = 0 if e[i - 1] == r[j - 1] else 1
            if d[i][j] == d[i - 1][j - 1] + cost:
                ops.append(("diag", i - 1, j - 1))
                i -= 1
                j -= 1
                continue
        if i > 0 and d[i][j] == d[i - 1][j] + 1:
            ops.append(("skip", i - 1, -1))
            i -= 1
        else:
            ops.append(("ins", -1, j - 1))
            j -= 1
    ops.reverse()
    return ops


def score(
    expected_text: str,
    recognised: list[dict[str, Any]],
    grade: int = 2,
    duration_override_sec: Optional[float] = None,
    language: str = "hi",
) -> dict[str, Any]:
    """Score a reading attempt. Returns a dict matching ScoreResult."""
    # Expected words
    exp_display: list[str] = []
    exp_keys: list[str] = []
    exp_ph: list[str] = []
    for tok in tokenise(expected_text):
        key = normalise_word(tok)
        if key:
            exp_display.append(tok)
            exp_keys.append(key)
            exp_ph.append(phonetic_key(tok) or key)

    # Recognised words
    recs: list[_Rec] = []
    for item in recognised:
        prob = item.get("prob")
        for tok in tokenise(str(item.get("word", ""))):
            if not normalise_word(tok):
                continue
            recs.append(
                {
                    "heard": tok,
                    "key": normalise_word(tok),
                    "ph": phonetic_key(tok) or normalise_word(tok),
                    "start": float(item.get("start", 0.0)),
                    "end": float(item.get("end", 0.0)),
                    "prob": None if prob is None else float(prob),
                }
            )
    # Alignment compares sound-alike keys (spec §3), so a recogniser spelling variant costs nothing.
    ops = _align(exp_ph, [rc["ph"] for rc in recs])

    word_results: list[dict[str, Any]] = [{} for _ in exp_display]
    rec_to_exp: list[Optional[int]] = [None] * len(recs)
    insertions = 0
    for pos, (op, i, j) in enumerate(ops):
        if op == "diag":
            rc = recs[j]
            ek = exp_keys[i]
            if ek == rc["key"] or exp_ph[i] == rc["ph"]:
                status = "correct"
                if rc["prob"] is not None and rc["prob"] < LOW_PROB_THRESHOLD:
                    status = "check"
            elif len(ek) >= 3 and _char_distance(ek, rc["key"]) <= 1:
                status = "check"
            else:
                status = "wrong"
            word_results[i] = {"word": exp_display[i], "status": status, "heard": rc["heard"]}
            rec_to_exp[j] = i
        elif op == "skip":
            word_results[i] = {"word": exp_display[i], "status": "skipped"}
        else:
            insertions += 1
            # first expected word later in the alignment
            nxt: Optional[int] = None
            for op2, i2, _ in ops[pos + 1 :]:
                if op2 != "ins":
                    nxt = i2
                    break
            rec_to_exp[j] = nxt

    correct = sum(1 for w in word_results if w["status"] == "correct")
    total = len(exp_display)

    # Duration
    if duration_override_sec is not None:
        duration_raw = float(duration_override_sec)
    elif recs:
        duration_raw = recs[-1]["end"] - recs[0]["start"]
    else:
        duration_raw = 0.0
    effective = max(duration_raw, MIN_EFFECTIVE_DURATION_SEC)
    cwpm = int(math.floor(correct / (effective / 60) + 0.5))
    accuracy = _round_half_up(correct / total, 3) if total else 0

    # Long pauses
    long_pauses: list[dict[str, Any]] = []
    pause_words: set[str] = set()
    for j in range(len(recs) - 1):
        gap = recs[j + 1]["start"] - recs[j]["end"]
        if gap > PAUSE_THRESHOLD_SEC:
            ei = rec_to_exp[j + 1]
            if ei is None:
                continue
            long_pauses.append({"before_word": exp_display[ei], "gap_sec": _round_half_up(gap, 2)})
            pause_words.add(exp_display[ei])

    # Difficult words
    difficult: list[str] = []
    for w in word_results:
        if w["status"] in ("wrong", "check", "skipped") or w["word"] in pause_words:
            if w["word"] not in difficult:
                difficult.append(w["word"])
                if len(difficult) >= MAX_DIFFICULT_WORDS:
                    break

    return {
        "word_results": word_results,
        "insertions": insertions,
        "correct": correct,
        "total": total,
        "cwpm": cwpm,
        "accuracy": accuracy,
        "duration_sec": _round_half_up(duration_raw, 2),
        "long_pauses": long_pauses,
        "difficult_words": difficult,
        "band": band_for(cwpm, grade, language),
    }
