"""Incremental live alignment (Agent 2) — pure, no I/O, no ASR. contracts/ws-protocol.md "partial".

Live layer only: drives highlighting and "where am I". It is NEVER the score
(the final pass re-transcribes the whole recording and app.scoring decides).

Two pieces:
* ``merge_words``  — merge one live window's words into the session transcript,
  de-duplicating the overlap by ABSOLUTE timestamps (window offset + word time).
* ``LiveAligner``  — prefix (semi-global) alignment of the transcript against the
  passage tokens, producing per-word statuses and a ``current_index`` that never
  moves backwards by more than ``MAX_BACKWARD`` words.

Reuses app.scoring's normaliser/tokeniser read-only (scoring.py is frozen).
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Iterable, Optional

from app.scoring import _char_distance, phonetic_key, tokenise  # read-only reuse (sound-alike keys, spec §1b)

MAX_BACKWARD = 2
# Words that start within this many seconds after a window's start may be cut in half
# (the window began mid-word); the older transcript wins there.
EDGE_SEC = 0.5
# A new word equal to the last kept word and starting within this many seconds of it
# is the same utterance seen twice (timestamp drift between windows).
DUP_SEC = 0.6


@dataclass(frozen=True)
class LiveWord:
    key: str      # normalised token
    heard: str
    start: float  # absolute seconds since the session's first audio sample
    end: float


def to_live_words(words: Iterable[dict], offset_sec: float) -> list[LiveWord]:
    """Whisper/mock words (window-relative times) → absolute, normalised LiveWords."""
    out: list[LiveWord] = []
    for w in words:
        start = float(w.get("start", 0.0)) + offset_sec
        end = float(w.get("end", start - offset_sec)) + offset_sec
        for tok in tokenise(str(w.get("word", ""))):
            key = phonetic_key(tok)
            if key:
                out.append(LiveWord(key=key, heard=tok, start=round(start, 3), end=round(end, 3)))
    return out


def merge_words(transcript: list[LiveWord], new: list[LiveWord], window_start: float) -> list[LiveWord]:
    """Replace the part of ``transcript`` covered by the new window with the window's words.

    * Old words that start before ``cut`` are kept (they are outside the window, or at its
      possibly cut-off left edge); new words that start at or after ``cut`` are appended.
    * ``cut = window_start + EDGE_SEC`` (0 for the very first window).
    * A new word equal to the last kept word within DUP_SEC is dropped (drift duplicate).
    Pure: returns a new list.
    """
    cut = window_start + EDGE_SEC if window_start > 0 else 0.0
    kept = [w for w in transcript if w.start < cut]
    fresh = sorted((w for w in new if w.start >= cut), key=lambda w: w.start)
    if kept and fresh and fresh[0].key == kept[-1].key and abs(fresh[0].start - kept[-1].start) < DUP_SEC:
        fresh = fresh[1:]
    return kept + fresh


def _similar(a: str, b: str) -> bool:
    return a == b or (len(a) >= 3 and _char_distance(a, b) <= 1)


def align_prefix(expected: list[str], heard: list[str]) -> list[Optional[str]]:
    """Semi-global alignment: ``heard`` covers a PREFIX of ``expected`` (the unread rest is free).

    Returns one entry per expected key: "correct", "wrong" (substituted or skipped inside
    the read part) or None (pending, i.e. after the furthest aligned word).
    """
    n, m = len(expected), len(heard)
    if n == 0:
        return []
    if m == 0:
        return [None] * n
    # d[i][j]: cost of aligning expected[:i] with heard[:j]
    d = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n + 1):
        d[i][0] = i
    for j in range(m + 1):
        d[0][j] = j
    for i in range(1, n + 1):
        ei = expected[i - 1]
        row, prev = d[i], d[i - 1]
        for j in range(1, m + 1):
            sub = 0 if _similar(ei, heard[j - 1]) else 1
            row[j] = min(prev[j - 1] + sub, prev[j] + 1, row[j - 1] + 1)
    # Free unread suffix: the end row with the lowest cost (ties → the shortest prefix,
    # so a stray word never makes the pointer leap ahead).
    best_i = min(range(n + 1), key=lambda i: (d[i][m], i))
    statuses: list[Optional[str]] = [None] * n
    i, j = best_i, m
    while i > 0 and j > 0:
        sub = 0 if _similar(expected[i - 1], heard[j - 1]) else 1
        if d[i][j] == d[i - 1][j - 1] + sub:
            statuses[i - 1] = "correct" if sub == 0 else "wrong"
            i, j = i - 1, j - 1
        elif d[i][j] == d[i - 1][j] + 1:
            statuses[i - 1] = "wrong"  # skipped inside the read part
            i -= 1
        else:
            j -= 1  # insertion (extra word)
    while i > 0:
        statuses[i - 1] = "wrong"
        i -= 1
    return statuses


@dataclass
class LiveAligner:
    """Session-level live state for one passage. Call ``update(transcript)`` each tick."""

    passage_text: str
    expected: list[str] = field(init=False)
    statuses: list[str] = field(init=False)
    current_index: int = field(init=False, default=0)

    def __post_init__(self) -> None:
        # Index-aligned with app.scoring.tokenise(passage.text) (the contract); a token with an
        # empty normalised form gets a key nothing can match.
        self.expected = [phonetic_key(t) or "\x00" for t in tokenise(self.passage_text)]
        self.statuses = ["pending"] * len(self.expected)

    def update(self, transcript: list[LiveWord]) -> bool:
        """Re-align; returns True if statuses or current_index changed."""
        raw = align_prefix(self.expected, [w.key for w in transcript])
        furthest = max((i + 1 for i, s in enumerate(raw) if s is not None), default=0)
        new_index = max(furthest, self.current_index - MAX_BACKWARD)
        new_status: list[str] = []
        for i, s in enumerate(raw):
            prev = self.statuses[i]
            if i >= new_index:
                new_status.append("pending")
            elif s is None:
                new_status.append(prev)  # clamped region: keep what we showed before
            elif prev == "correct" and s == "wrong":
                new_status.append("correct")  # sticky: never flicker a good word to red
            else:
                new_status.append(s)
        changed = new_status != self.statuses or new_index != self.current_index
        self.statuses, self.current_index = new_status, new_index
        return changed

    def message(self, elapsed_sec: float) -> dict:
        return {
            "type": "partial",
            "words": [{"index": i, "status": s} for i, s in enumerate(self.statuses)],
            "current_index": self.current_index,
            "elapsed_sec": round(elapsed_sec, 2),
        }
