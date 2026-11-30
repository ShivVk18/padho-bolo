"""Feedback (LLM + template fallback) tests — Ollama is always mocked (Agent 2)."""
from __future__ import annotations

import json

import httpx
import pytest

from app import feedback
from app.config import settings


def ollama_transport(response_text: str | None = None, models=("qwen2.5:3b",), tags_status=200,
                     generate_exc: Exception | None = None, calls: list | None = None):
    def handler(request: httpx.Request) -> httpx.Response:
        if calls is not None:
            calls.append((request.method, request.url.path,
                          json.loads(request.content) if request.content else None))
        if request.url.path == "/api/tags":
            return httpx.Response(tags_status, json={"models": [{"name": m, "model": m} for m in models]})
        if request.url.path == "/api/generate":
            if generate_exc is not None:
                raise generate_exc
            return httpx.Response(200, json={"response": response_text, "done": True})
        return httpx.Response(404)

    return httpx.MockTransport(handler)


@pytest.fixture(autouse=True)
def _llm(monkeypatch):
    monkeypatch.setattr(settings, "LLM_ENABLED", True)
    monkeypatch.setattr(settings, "OLLAMA_MODEL", "qwen2.5:3b")
    feedback.reset_cache()
    yield
    feedback.reset_cache()


def use(monkeypatch, transport):
    monkeypatch.setattr(feedback, "_transport", transport)
    feedback.reset_cache()


ARGS = dict(name="रिया", cwpm=42, change_vs_last=5, difficult_words=["बाज़ार", "खिड़की"], band="yellow",
            streak_days=2, correct=30)


# ---- availability ----------------------------------------------------------

def test_llm_disabled_is_unavailable(monkeypatch):
    monkeypatch.setattr(settings, "LLM_ENABLED", False)
    calls: list = []
    use(monkeypatch, ollama_transport("x", calls=calls))
    assert feedback.llm_available() is False
    assert calls == []  # never touches the network when disabled


def test_unreachable_is_unavailable(monkeypatch):
    def boom(request):
        raise httpx.ConnectError("refused", request=request)

    use(monkeypatch, httpx.MockTransport(boom))
    assert feedback.llm_available() is False


def test_missing_model_is_unavailable(monkeypatch):
    use(monkeypatch, ollama_transport("x", models=("llama3:8b",)))
    assert feedback.llm_available() is False


def test_available_and_cached(monkeypatch):
    calls: list = []
    use(monkeypatch, ollama_transport("x", calls=calls))
    assert feedback.llm_available() is True
    assert feedback.llm_available() is True
    assert [c[1] for c in calls] == ["/api/tags"]  # second probe served from cache


def test_model_without_tag_matches_latest(monkeypatch):
    monkeypatch.setattr(settings, "OLLAMA_MODEL", "llama3")
    use(monkeypatch, ollama_transport("x", models=("llama3:latest",)))
    assert feedback.llm_available() is True


# ---- attempt feedback --------------------------------------------------------

def test_llm_unavailable_uses_template(monkeypatch):
    monkeypatch.setattr(settings, "LLM_ENABLED", False)
    text, source = feedback.attempt_feedback_hi(**ARGS)
    assert source == "template"
    assert text.startswith("आज रिया ने हिंदी में 42 शब्द प्रति मिनट सही पढ़े।")
    assert "5 ज़्यादा" in text and "'बाज़ार' और 'खिड़की'" in text


GOOD = "आज रिया ने 42 शब्द प्रति मिनट सही पढ़े। पिछली बार से बेहतर! 'बाज़ार' कल फिर पढ़ेंगे।"


def test_llm_good_output_is_used(monkeypatch):
    calls: list = []
    use(monkeypatch, ollama_transport(f'  "{GOOD}"\n', calls=calls))
    text, source = feedback.attempt_feedback_hi(**ARGS)
    assert source == "llm"
    assert text == GOOD
    gen = [c for c in calls if c[1] == "/api/generate"][0][2]
    assert gen["stream"] is False and gen["model"] == "qwen2.5:3b"
    assert gen["options"]["temperature"] <= 0.3
    # all numbers are passed explicitly
    for needle in ("रिया", "42", "5 more", "बाज़ार", "Days in a row of practice: 2"):
        assert needle in gen["prompt"]


def test_llm_devanagari_digits_accepted(monkeypatch):
    use(monkeypatch, ollama_transport("आज रिया ने ४२ शब्द प्रति मिनट सही पढ़े। शाबाश!"))
    assert feedback.attempt_feedback_hi(**ARGS)[1] == "llm"


@pytest.mark.parametrize("bad", [
    "Today Riya read 42 correct words per minute. Great job!",                # English
    "आज रिया ने बहुत अच्छा पढ़ा। शाबाश! कल फिर पढ़ेंगे।",                      # number missing
    "आज रिया ने 420 शब्द प्रति मिनट सही पढ़े।",                                 # wrong number (42 only as part of 420)
    "आज रिया ने 43 शब्द प्रति मिनट सही पढ़े।",                                  # wrong number
    "आज रिया ने 42 शब्द पढ़े। " + "बहुत अच्छा " * 40,                            # too long
    "आज रिया ने 42 शब्द प्रति मिनट सही पढ़े। She did very well today.",          # English sentence
    "",                                                                         # empty
])
def test_llm_bad_output_falls_back(monkeypatch, bad):
    use(monkeypatch, ollama_transport(bad))
    text, source = feedback.attempt_feedback_hi(**ARGS)
    assert source == "template"
    assert "42" in text


def test_llm_timeout_falls_back_and_marks_unavailable(monkeypatch):
    calls: list = []
    use(monkeypatch, ollama_transport(generate_exc=httpx.ReadTimeout("slow"), calls=calls))
    assert feedback.attempt_feedback_hi(**ARGS)[1] == "template"
    assert feedback.llm_available() is False  # cached as down: no 8 s wait next time
    assert len([c for c in calls if c[1] == "/api/tags"]) == 1


def test_llm_non_json_falls_back(monkeypatch):
    use(monkeypatch, httpx.MockTransport(
        lambda r: httpx.Response(200, json={"models": [{"name": "qwen2.5:3b"}]})
        if r.url.path == "/api/tags" else httpx.Response(200, text="not json")))
    assert feedback.attempt_feedback_hi(**ARGS)[1] == "template"


# ---- templates ----------------------------------------------------------------

def tmpl(**kw):
    args = {**ARGS, **kw}
    return feedback.template_feedback(**args)


def test_template_variants():
    assert "पहली कोशिश" in tmpl(change_vs_last=None)
    assert "पिछली बार से 5 ज़्यादा" in tmpl(change_vs_last=5)
    assert "पिछली बार जितने ही" in tmpl(change_vs_last=0)
    dropped = tmpl(change_vs_last=-4)
    assert "थोड़े कम" in dropped and "4" not in dropped.replace("42", "")  # gentle, no drop number
    assert "बहुत बढ़िया" in tmpl(band="green", cwpm=50)
    assert "बहुत बढ़िया" not in tmpl(band="yellow")
    assert "3 दिन से लगातार" in tmpl(streak_days=3)


def test_template_difficult_word_counts():
    assert "कोई भी शब्द मुश्किल नहीं लगा" in tmpl(difficult_words=[])
    one = tmpl(difficult_words=["बाज़ार"])
    assert "'बाज़ार' में" in one and "इसे फिर" in one
    many = tmpl(difficult_words=["बाज़ार", "खिड़की", "पतंग"])
    assert "'बाज़ार' और 'खिड़की' में" in many and "पतंग" not in many and "इन्हें फिर" in many


def test_template_zero_read_is_gentle_and_skips_llm(monkeypatch):
    calls: list = []
    use(monkeypatch, ollama_transport(GOOD, calls=calls))
    text, source = feedback.attempt_feedback_hi(**{**ARGS, "cwpm": 0, "correct": 0})
    assert source == "template"
    assert "फिर से" in text and "0" not in text
    assert not [c for c in calls if c[1] == "/api/generate"]


def test_template_is_deterministic():
    assert tmpl() == tmpl()


def test_template_output_passes_own_validation():
    for kw in [{}, {"change_vs_last": None}, {"change_vs_last": -3}, {"band": "green"}, {"difficult_words": []}]:
        t = tmpl(**kw)
        assert feedback.is_valid_hindi(t, ARGS["cwpm"]), t


# ---- weekly summary ------------------------------------------------------------

WEEK = {"count": 4, "avg_cwpm": 38, "best_cwpm": 45, "first_cwpm": 30, "last_cwpm": 45, "days_practised": 3}


def test_weekly_template_no_attempts(monkeypatch):
    calls: list = []
    use(monkeypatch, ollama_transport(GOOD, calls=calls))
    empty = {"count": 0, "avg_cwpm": 0, "best_cwpm": 0, "first_cwpm": 0, "last_cwpm": 0, "days_practised": 0}
    text, source = feedback.weekly_summary_hi("रिया", empty, 0, [])
    assert source == "template" and "शुरू" in text
    assert not [c for c in calls if c[1] == "/api/generate"]


def test_weekly_template_content(monkeypatch):
    monkeypatch.setattr(settings, "LLM_ENABLED", False)
    text, source = feedback.weekly_summary_hi("रिया", WEEK, 3, ["बाज़ार", "खिड़की"])
    assert source == "template"
    for needle in ("3 दिन हिंदी पढ़ने का अभ्यास", "38 शब्द प्रति मिनट", "सबसे अच्छा 45", "15 ज़्यादा", "'बाज़ार' और 'खिड़की'"):
        assert needle in text
    assert feedback.is_valid_hindi(text, 38)


def test_weekly_llm_good_and_bad(monkeypatch):
    use(monkeypatch, ollama_transport("इस हफ़्ते रिया ने औसतन 38 शब्द प्रति मिनट सही पढ़े। शाबाश!"))
    assert feedback.weekly_summary_hi("रिया", WEEK, 3, [])[1] == "llm"
    use(monkeypatch, ollama_transport("This week Riya read 38 words per minute on average."))
    assert feedback.weekly_summary_hi("रिया", WEEK, 3, [])[1] == "template"


# ---- validation helpers ----------------------------------------------------------

def test_validation_helpers():
    assert feedback.contains_number("आज ४२ शब्द", 42)
    assert not feedback.contains_number("आज 142 शब्द", 42)
    assert feedback.devanagari_ratio("नमस्ते OK") > 0.7
    assert feedback.devanagari_ratio("hello world") == 0
    assert feedback.clean_llm_text('Response: "नमस्ते  दुनिया"') == "नमस्ते दुनिया"


def test_weekly_all_zero_is_gentle(monkeypatch):
    monkeypatch.setattr(settings, "LLM_ENABLED", False)
    week = {"count": 2, "avg_cwpm": 0, "best_cwpm": 0, "first_cwpm": 0, "last_cwpm": 0, "days_practised": 1}
    text, source = feedback.weekly_summary_hi("रिया", week, 1, ["है"])
    assert source == "template" and "0" not in text and "कोशिश" in text


# ---- ASR wrapper (fake model; never loads Whisper) ------------------------------

def test_asr_transcribe_params_and_output():
    from types import SimpleNamespace

    from app import asr

    seen = {}

    class FakeModel:
        def transcribe(self, path, **kw):
            seen.update(kw, path=path)
            words = [SimpleNamespace(word=" नमस्ते", start=0.1, end=0.5, probability=0.9),
                     SimpleNamespace(word=" ", start=0.5, end=0.6, probability=0.1),
                     SimpleNamespace(word="दुनिया ", start=0.6, end=1.0, probability=0.8)]
            return iter([SimpleNamespace(words=words)]), None

    asr._reset_for_tests(model=FakeModel(), status_value="ready")
    try:
        out = asr.transcribe("x.wav")
    finally:
        asr._reset_for_tests()
    assert out == [{"word": "नमस्ते", "start": 0.1, "end": 0.5, "prob": 0.9},
                   {"word": "दुनिया", "start": 0.6, "end": 1.0, "prob": 0.8}]
    assert seen["language"] == "hi" and seen["task"] == "transcribe" and seen["word_timestamps"] is True
    assert seen["vad_filter"] is True and seen["beam_size"] == 5 and seen["temperature"] == 0
    assert seen["condition_on_previous_text"] is False
    assert "initial_prompt" not in seen and "hotwords" not in seen  # never bias toward the passage


def test_asr_not_ready_raises():
    from app import asr

    asr._reset_for_tests(status_value="loading")
    with pytest.raises(asr.AsrNotReady):
        asr.transcribe("x.wav")


# ---- v2: reading language + English feedback --------------------------------


def test_hindi_feedback_for_english_reader(monkeypatch):
    monkeypatch.setattr(settings, "LLM_ENABLED", False)
    text, source = feedback.attempt_feedback_hi(**{**ARGS, "difficult_words": ["market", "kite"], "language": "en"})
    assert source == "template"
    assert text.startswith("आज रिया ने अंग्रेज़ी में 42 शब्द प्रति मिनट सही पढ़े।")
    assert "'market' और 'kite'" in text
    assert feedback.is_valid_hindi(text, 42)  # single English words in quotes stay valid Hindi feedback


def test_english_feedback_templates():
    t = feedback.template_feedback_en("Riya", 42, 5, ["market", "kite"], "yellow", 3, 20, language="en")
    assert t.startswith("Today Riya read 42 English words correctly per minute.")
    assert "5 more than last time" in t and "3 days of reading in a row" in t
    assert "'market' and 'kite' were a little tricky" in t
    assert feedback.template_feedback_en("Riya", 42, None, [], "green", 0, 20, language="hi").startswith(
        "Today Riya read 42 Hindi words correctly per minute. This was the first reading")
    assert "No word was difficult today." in feedback.template_feedback_en("Riya", 42, 0, [], "green", 0, 20)
    assert "'kite' was a little tricky" in feedback.template_feedback_en("Riya", 42, -3, ["kite"], "red", 0, 20)
    assert "A little less than last time" in feedback.template_feedback_en("Riya", 42, -3, ["kite"], "red", 0, 20)
    zero = feedback.template_feedback_en("Riya", 0, None, [], "red", 0, 0)
    assert "couldn't hear Riya clearly" in zero
    assert feedback.template_feedback_en("", 30, None, [], "yellow").startswith("Today your child read 30")


def test_english_weekly_summary():
    assert "hasn't read in English yet this week" in feedback.weekly_summary_en("Riya", {}, 0, [], language="en")
    text = feedback.weekly_summary_en("Riya", WEEK, 3, ["market", "kite"], language="en")
    for needle in ("practised reading English on 3 days", "On average 38 words", "the best was 45",
                   "15 more than at the start", "3 days of reading in a row", "Keep practising 'market' and 'kite'."):
        assert needle in text, needle
    assert text.isascii() or "—" in text


def test_weekly_hindi_names_reading_language(monkeypatch):
    monkeypatch.setattr(settings, "LLM_ENABLED", False)
    text, _ = feedback.weekly_summary_hi("रिया", WEEK, 3, ["kite"], language="en")
    assert "3 दिन अंग्रेज़ी पढ़ने का अभ्यास" in text


# ---- OpenAI-compatible provider (Gemini / Groq / ...) -------------------------------------------

def openai_transport(content: str | None = None, status=200, finish_reason="stop", calls: list | None = None):
    def handler(request: httpx.Request) -> httpx.Response:
        if calls is not None:
            calls.append((request.method, str(request.url), request.headers.get("authorization"),
                          json.loads(request.content) if request.content else None))
        if request.url.path.endswith("/chat/completions"):
            return httpx.Response(status, json={"choices": [
                {"index": 0, "finish_reason": finish_reason, "message": {"role": "assistant", "content": content}}]})
        return httpx.Response(404)

    return httpx.MockTransport(handler)


@pytest.fixture()
def gemini(monkeypatch):
    monkeypatch.setattr(settings, "LLM_PROVIDER", "auto")
    monkeypatch.setattr(settings, "LLM_API_KEY", "test-key")
    monkeypatch.setattr(settings, "LLM_BASE_URL", "https://generativelanguage.googleapis.com/v1beta/openai")
    monkeypatch.setattr(settings, "LLM_MODEL", "gemini-2.5-flash")
    monkeypatch.setattr(settings, "LLM_REASONING_EFFORT", None)


def test_auto_provider_picks_api_only_with_key(monkeypatch):
    monkeypatch.setattr(settings, "LLM_PROVIDER", "auto")
    monkeypatch.setattr(settings, "LLM_API_KEY", None)
    assert settings.llm_provider == "ollama"
    monkeypatch.setattr(settings, "LLM_API_KEY", "k")
    assert settings.llm_provider == "openai"
    assert settings.llm_model == settings.LLM_MODEL


def test_openai_provider_without_key_is_unavailable(monkeypatch):
    monkeypatch.setattr(settings, "LLM_PROVIDER", "openai")
    calls: list = []
    use(monkeypatch, openai_transport("x", calls=calls))
    assert feedback.llm_available() is False
    assert feedback.llm_generate("hi") is None
    assert calls == []


def test_gemini_feedback_uses_chat_completions(monkeypatch, gemini):
    calls: list = []
    use(monkeypatch, openai_transport(GOOD, calls=calls))
    assert feedback.llm_available() is True  # no probe request spends quota
    assert calls == []
    text, source = feedback.attempt_feedback_hi(**ARGS)
    assert (text, source) == (GOOD, "llm")
    method, url, auth, body = calls[0]
    assert method == "POST"
    assert url == "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
    assert auth == "Bearer test-key"
    assert body["model"] == "gemini-2.5-flash"
    assert body["reasoning_effort"] == "none"  # Gemini thinking off: it would eat max_tokens
    assert [m["role"] for m in body["messages"]] == ["system", "user"]


def test_other_providers_get_no_reasoning_effort(monkeypatch, gemini):
    monkeypatch.setattr(settings, "LLM_BASE_URL", "https://api.groq.com/openai/v1")
    calls: list = []
    use(monkeypatch, openai_transport(GOOD, calls=calls))
    feedback.attempt_feedback_hi(**ARGS)
    assert calls[0][1] == "https://api.groq.com/openai/v1/chat/completions"
    assert "reasoning_effort" not in calls[0][3]


@pytest.mark.parametrize("transport", [openai_transport(status=429), openai_transport(status=401),
                                       openai_transport(GOOD, finish_reason="length")])
def test_api_failures_fall_back_to_template(monkeypatch, gemini, transport):
    use(monkeypatch, transport)
    text, source = feedback.attempt_feedback_hi(**ARGS)
    assert source == "template"
    assert "42" in text


def test_api_failure_backs_off(monkeypatch, gemini):
    calls: list = []
    use(monkeypatch, openai_transport(status=429, calls=calls))
    feedback.attempt_feedback_hi(**ARGS)
    assert feedback.llm_available() is False  # quota hit: stop calling for ~30 s
    feedback.attempt_feedback_hi(**ARGS)
    assert len(calls) == 1
