import json

import pytest

from tests.conftest import CONTRACTS

from app.scoring import BANDS, band_for, normalise_word, score, tokenise

FIXTURES = json.loads((CONTRACTS / "scoring-fixtures.json").read_text(encoding="utf-8"))
CASES = FIXTURES["cases"]


@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_fixture(case: dict) -> None:
    out = score(
        case["expected_text"],
        case["recognised_words"],
        grade=case["grade"],
        duration_override_sec=case.get("duration_override_sec"),
        language=case.get("language", "hi"),
    )
    assert out == case["expected_output"]
    for wr in out["word_results"]:
        if wr["status"] == "skipped":
            assert "heard" not in wr


def test_fixtures_present() -> None:
    assert len(CASES) >= 25
    assert {c.get("language", "hi") for c in CASES} == {"hi", "en"}


def test_normalise_nukta_both_forms() -> None:
    assert normalise_word("बाज़ार") == "बाजार"
    assert normalise_word("फ़ल") == "फल"  # precomposed फ़
    assert normalise_word("फ़ल") == "फल"  # combining nukta


def test_normalise_chandrabindu_zw_lower() -> None:
    assert normalise_word("माँ") == "मां"
    assert normalise_word("क‍्‌ष") == "क्ष"
    assert normalise_word("HeLLo") == "hello"


def test_tokenise() -> None:
    assert tokenise("राम, बाज़ार गया।  उसने— “आम” खरीदे…") == ["राम", "बाज़ार", "गया", "उसने", "आम", "खरीदे"]
    assert tokenise(" ।। ... ") == []
    assert tokenise("") == []


def test_bands_and_unknown_grade() -> None:
    assert set(BANDS) == {"hi", "en"}
    assert set(BANDS["hi"]) == {1, 2, 3} and set(BANDS["en"]) == {1, 2, 3}
    out = score("राम", [{"word": "राम", "start": 0.0, "end": 1.0, "prob": None}], grade=9)
    assert out["cwpm"] == 20 and out["band"] == "red"


def test_half_up_not_bankers() -> None:
    # 1 correct word over 2.4 s -> clamped 3 s -> 20; 5 correct over 12 s -> 25.0
    words = [{"word": w, "start": float(i), "end": float(i) + 0.5, "prob": 0.9} for i, w in enumerate("क ख ग घ च".split())]
    out = score("क ख ग घ च", words, duration_override_sec=12.0)
    assert out["cwpm"] == 25
    assert out["band"] == "yellow"


def test_apostrophes_join_and_display() -> None:
    assert tokenise("She can't go") == ["She", "can't", "go"]
    assert tokenise("‘hello’ it’s 'me'") == ["hello", "it’s", "me"]
    assert tokenise("' ’ ‘") == []
    for v in ["can't", "can’t", "can‘t", "canʼt", "cant", "CAN'T"]:
        assert normalise_word(v) == "cant"


def test_band_for_per_language() -> None:
    assert BANDS["en"] == {1: (20, 40), 2: (30, 60), 3: (40, 80)}
    assert band_for(53, 3, "hi") == "green"
    assert band_for(53, 3, "en") == "yellow"
    assert band_for(19, 1, "en") == "red"
    assert band_for(60, 2, "en") == "green"
    assert band_for(50, 9, "xx") == band_for(50, 2, "hi")  # unknown language/grade fallbacks
