"""Unit tests for the pure live alignment (app.live_align) and ReadingSession audio handling."""
from __future__ import annotations

import numpy as np

from app.config import settings
from app.live import ReadingSession
from app.live_align import LiveAligner, LiveWord, align_prefix, merge_words, to_live_words

TEXT = "राम बाज़ार गया। उसने आम खरीदे और घर आया।"
TOKENS = ["राम", "बाज़ार", "गया", "उसने", "आम", "खरीदे", "और", "घर", "आया"]


def lw(word, start):
    return to_live_words([{"word": word, "start": start, "end": start + 0.3}], 0.0)[0]


def test_to_live_words_offsets_and_normalises():
    out = to_live_words([{"word": " बाज़ार,", "start": 0.5, "end": 0.9}, {"word": "।", "start": 1, "end": 1.1}], 10.0)
    assert len(out) == 1
    assert out[0].start == 10.5 and out[0].end == 10.9
    assert out[0].key == "बाजार"  # nukta removed by the scoring normaliser


def test_merge_first_window_takes_everything():
    new = [lw("राम", 0.1), lw("बाज़ार", 0.6)]
    assert merge_words([], new, 0.0) == new


def test_merge_replaces_overlap_by_absolute_time():
    old = [lw("राम", 0.3), lw("बाज़ार", 1.0), lw("ग", 2.4)]  # "ग" = a half-heard word at the old window's end
    # New window starts at 1.5 s; it re-hears "गया" fully at 2.3 s plus a new word.
    new = to_live_words([{"word": "गया", "start": 0.8, "end": 1.1}, {"word": "उसने", "start": 1.4, "end": 1.7}], 1.5)
    merged = merge_words(old, new, 1.5)
    assert [w.heard for w in merged] == ["राम", "बाज़ार", "गया", "उसने"]
    assert all(merged[i].start <= merged[i + 1].start for i in range(len(merged) - 1))


def test_merge_left_edge_keeps_old_words():
    old = [lw("राम", 0.3), lw("बाज़ार", 1.6)]
    # The new window starts mid-word at 1.5 s: a cut-off fragment at 1.55 s must be ignored.
    new = to_live_words([{"word": "जार", "start": 0.05, "end": 0.3}, {"word": "गया", "start": 0.8, "end": 1.1}], 1.5)
    merged = merge_words(old, new, 1.5)
    assert [w.heard for w in merged] == ["राम", "बाज़ार", "गया"]


def test_merge_drops_drift_duplicate():
    old = [lw("राम", 0.3), lw("बाज़ार", 1.9)]
    new = to_live_words([{"word": "बाज़ार", "start": 0.55, "end": 0.9}], 1.5)  # abs 2.05 ≥ cut 2.0
    merged = merge_words(old, new, 1.5)
    assert [w.heard for w in merged] == ["राम", "बाज़ार"]


def test_align_prefix_unread_rest_is_pending():
    exp = ["a", "b", "c", "d", "e"]
    assert align_prefix(exp, ["a", "b"]) == ["correct", "correct", None, None, None]
    assert align_prefix(exp, []) == [None] * 5
    assert align_prefix([], ["a"]) == []


def test_align_prefix_wrong_and_skip_inside_read_part():
    exp = ["aaa", "bbb", "ccc", "ddd", "eee"]
    assert align_prefix(exp, ["aaa", "xxx", "ccc"]) == ["correct", "wrong", "correct", None, None]
    # a skipped word is only decided once reading continues past it
    assert align_prefix(exp, ["aaa", "ccc", "ddd"]) == ["correct", "wrong", "correct", "correct", None]
    # near-miss (1 char) counts as read correctly for the gentle live view
    assert align_prefix(exp, ["aab"]) == ["correct", None, None, None, None]


def test_align_prefix_stray_word_does_not_leap_ahead():
    exp = ["a", "b", "c", "d", "e", "f", "z"]
    # "z" appears much later in the passage: the pointer must not leap to it.
    st = align_prefix(exp, ["a", "b", "z"])
    assert st[:2] == ["correct", "correct"] and st[3:] == [None] * 4


def words(*pairs):
    return [lw(w, t) for w, t in pairs]


def test_aligner_progress_and_message():
    al = LiveAligner(TEXT)
    assert al.expected[1] == "बाजार" and len(al.expected) == len(TOKENS)
    assert al.update(words(("राम", 0.3), ("बाज़ार", 0.8))) is True
    assert al.current_index == 2
    msg = al.message(1.5)
    assert msg["type"] == "partial" and msg["current_index"] == 2 and msg["elapsed_sec"] == 1.5
    assert [w["status"] for w in msg["words"][:3]] == ["correct", "correct", "pending"]
    assert [w["index"] for w in msg["words"]] == list(range(len(TOKENS)))
    assert al.update(words(("राम", 0.3), ("बाज़ार", 0.8))) is False  # nothing changed → no partial


def test_aligner_never_jumps_back_more_than_two():
    al = LiveAligner(TEXT)
    al.update(words(*[(t, 0.3 + i * 0.4) for i, t in enumerate(TOKENS[:7])]))
    assert al.current_index == 7
    # A bad window loses most of the transcript: the pointer may move back at most 2.
    al.update(words(("राम", 0.3)))
    assert al.current_index == 5
    assert al.statuses[:5] == ["correct"] * 5  # clamped region keeps what was shown
    assert al.statuses[5:] == ["pending"] * (len(TOKENS) - 5)


def test_aligner_correct_words_are_sticky():
    al = LiveAligner(TEXT)
    al.update(words(("राम", 0.3), ("बाज़ार", 0.8), ("गया", 1.2)))
    al.update(words(("राम", 0.3), ("कमल", 0.8), ("गया", 1.2)))  # re-heard differently
    assert al.statuses[1] == "correct"


def test_aligner_marks_wrong_gently():
    al = LiveAligner(TEXT)
    al.update(words(("राम", 0.3), ("कमल", 0.8), ("गया", 1.2)))
    assert al.statuses[:3] == ["correct", "wrong", "correct"]
    assert al.current_index == 3


# ---- ReadingSession audio ----------------------------------------------------

def pcm(seconds, amp):
    n = int(seconds * 16000)
    t = np.arange(n) / 16000
    return (np.sin(2 * np.pi * 220 * t) * amp * 32767).astype("<i2").tobytes()


def make_session():
    return ReadingSession(session_id="s", child_id=1, passage_id=1, passage_text=TEXT)


def test_session_silence_after_speech(monkeypatch):
    monkeypatch.setattr(settings, "SILENCE_STOP_SEC", 1.0)
    s = make_session()
    assert s.add_audio(pcm(2.0, 0.0)) is None  # silence BEFORE speech never stops
    assert s.add_audio(pcm(1.0, 0.3)) is None
    assert s.add_audio(pcm(0.5, 0.0)) is None
    assert s.add_audio(pcm(0.5, 0.0)) == "silence"


def test_session_max_duration_truncates(monkeypatch):
    monkeypatch.setattr(settings, "MAX_AUDIO_SEC", 1.0)
    s = make_session()
    assert s.add_audio(pcm(0.75, 0.3)) is None
    assert s.add_audio(pcm(0.75, 0.3)) == "max_duration"
    assert s.buffered_sec == 1.0


def test_session_window_and_clear(monkeypatch):
    monkeypatch.setattr(settings, "LIVE_WINDOW_SEC", 1.0)
    s = make_session()
    s.add_audio(pcm(2.5, 0.3))
    win, start = s.window()
    assert len(win) == 32000 and start == 1.5
    assert s.all_audio().dtype == np.float32 and s.all_audio().size == 40000
    s.clear()
    assert len(s.pcm) == 0 and s.cleared and s.transcript == []


def test_session_apply_live_words():
    s = make_session()
    assert s.apply_live_words([{"word": "राम", "start": 0.3, "end": 0.6}], 0.0)
    assert s.aligner.current_index == 1
    assert isinstance(s.transcript[0], LiveWord)
