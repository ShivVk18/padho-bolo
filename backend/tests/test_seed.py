"""Seed bank (Agent 3): 45 original leveled Hindi passages + 9 English, upserted by text."""
from __future__ import annotations

import re
from collections import Counter

from sqlmodel import Session, select

from app import db
from app.models import Passage
from app.passages import BLOCKLIST, LEVEL_WORDS
from app.scoring import normalise_word, tokenise
from app.seed.passages import SEED_PASSAGES, SEED_PASSAGES_EN, seed_passages

# Devanagari letters/signs + the punctuation the seeds use (। , ? ! and the hyphen of छुक-छुक).
DEVANAGARI_ONLY = re.compile(r"^[ऀ-ॣ०-ॿ\s।,?!-]+$")
CONJUNCTS = ["क्ष", "त्र", "ज्ञ", "श्र", "द्ध", "स्त", "प्र"]


def test_at_least_three_per_grade_and_level():
    counts = Counter((p["grade"], p["level"]) for p in SEED_PASSAGES)
    for grade in (1, 2, 3):
        for level in range(1, 6):
            assert counts[(grade, level)] >= 3, (grade, level)
    assert len(SEED_PASSAGES) >= 45


def test_every_seed_fits_its_level_range_and_is_safe():
    for lang, seeds in (("hi", SEED_PASSAGES), ("en", SEED_PASSAGES_EN)):
        for p in seeds:
            n = len(tokenise(p["text"]))
            lo, hi = LEVEL_WORDS[p["grade"]][p["level"]]
            assert lo <= n <= hi, (lang, p["grade"], p["level"], n, p["text"][:30])
            if lang == "hi":
                assert DEVANAGARI_ONLY.match(p["text"]), p["text"][:30]
                keys = {normalise_word(t) for t in tokenise(p["text"])}
                assert not keys & BLOCKLIST, (keys & BLOCKLIST, p["text"][:30])


def test_texts_are_unique_and_length_grows_with_level():
    texts = [p["text"] for p in SEED_PASSAGES]
    assert len(set(texts)) == len(texts)
    for grade in (1, 2, 3):
        avg = []
        for level in range(1, 6):
            ns = [len(tokenise(p["text"])) for p in SEED_PASSAGES if (p["grade"], p["level"]) == (grade, level)]
            avg.append(sum(ns) / len(ns))
        assert avg == sorted(avg), (grade, avg)


def _conjunct_density(grade: int, levels: set[int]) -> float:
    """Conjuncts (virama + consonant) per word."""
    ps = [p["text"] for p in SEED_PASSAGES if p["grade"] == grade and p["level"] in levels]
    return sum(len(re.findall("्[क-ह]", t)) for t in ps) / sum(len(tokenise(t)) for t in ps)


def test_conjuncts_increase_with_level():
    for grade in (1, 2, 3):
        assert _conjunct_density(grade, {5}) > _conjunct_density(grade, {1}), grade
        assert _conjunct_density(grade, {4, 5}) > _conjunct_density(grade, {1, 2}), grade
    c3 = " ".join(p["text"] for p in SEED_PASSAGES if p["grade"] == 3)
    for c in CONJUNCTS:
        assert c in c3, c


def test_seed_upserts_by_text(engine):
    db.init_db(engine)
    with Session(engine) as s:
        assert len(s.exec(select(Passage).where(Passage.language == "hi")).all()) == len(SEED_PASSAGES)
        assert seed_passages(s) == 0
        # an "old" database: one v2 seed at level 1, one new seed missing
        old = s.exec(select(Passage).where(Passage.text == SEED_PASSAGES[9]["text"])).one()
        old_id = old.id
        old.level = 1
        s.add(old)
        gone = s.exec(select(Passage).where(Passage.text == SEED_PASSAGES[0]["text"])).one()
        s.delete(gone)
        s.commit()
        assert seed_passages(s) == 1
        s.expire_all()
        again = s.get(Passage, old_id)
        assert again.level == SEED_PASSAGES[9]["level"] == 4  # level updated in place, id kept
        assert seed_passages(s) == 0
        en = s.exec(select(Passage).where(Passage.language == "en")).all()
        assert len(en) == 9 and all(1 <= p.level <= 5 for p in en)
