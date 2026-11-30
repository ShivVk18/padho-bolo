"""Spoken Hindi feedback for parents (Agent 2).

The optional LLM (local Ollama, or a hosted OpenAI-compatible API such as Gemini) only *phrases* feedback; every number it may
mention is computed by deterministic code and passed in explicitly. LLM output
is validated and any failure (unreachable, timeout, English, wrong/missing
number, too long) falls back to deterministic Hindi templates.

All public functions return ``(text, source)`` with source in {"llm", "template"}.
They are blocking (httpx sync client) — call from a worker thread in async code.
"""
from __future__ import annotations

import logging
import re
import threading
import time
from typing import Any, Iterable

import httpx

from app.config import settings

log = logging.getLogger("padho.feedback")

HEALTH_TTL_SEC = 30.0
HEALTH_TIMEOUT_SEC = 1.0
MAX_WORDS = 60

# Tests may set this to an httpx.MockTransport. None = real network.
_transport: httpx.BaseTransport | None = None
_health_lock = threading.Lock()
_health_cache: dict[str, Any] = {"t": 0.0, "ok": False}

_DEVANAGARI_DIGITS = str.maketrans("0123456789", "०१२३४५६७८९")


# ---------------------------------------------------------------------------
# LLM plumbing: local Ollama or any OpenAI-compatible API (Gemini, Groq, ...)
# ---------------------------------------------------------------------------

def _client(timeout: float) -> httpx.Client:
    if settings.llm_provider == "openai":
        return httpx.Client(base_url=settings.LLM_BASE_URL.rstrip("/"), timeout=timeout, transport=_transport,
                            headers={"Authorization": f"Bearer {settings.LLM_API_KEY or ''}"})
    return httpx.Client(base_url=settings.OLLAMA_URL.rstrip("/"), timeout=timeout, transport=_transport)


def reset_cache() -> None:
    with _health_lock:
        _health_cache.update(t=0.0, ok=False)


def _mark(ok: bool) -> None:
    with _health_lock:
        _health_cache.update(t=time.monotonic(), ok=ok)


def _cached() -> bool | None:
    """The cached health result if it is still fresh, else None."""
    with _health_lock:
        if _health_cache["t"] > 0 and time.monotonic() - _health_cache["t"] < HEALTH_TTL_SEC:
            return bool(_health_cache["ok"])
    return None


def _model_listed(tags: dict, wanted: str) -> bool:
    candidates = {wanted} if ":" in wanted else {wanted, f"{wanted}:latest"}
    for m in tags.get("models") or []:
        if not isinstance(m, dict):
            continue
        if m.get("name") in candidates or m.get("model") in candidates:
            return True
    return False


def llm_available(force: bool = False) -> bool:
    """True if the configured LLM can be used. Cached for ~30 s.

    Ollama: probes /api/tags and checks OLLAMA_MODEL is pulled.
    OpenAI-compatible API: available whenever a key is set, unless a call failed in the last ~30 s
    (no probe request, so free-tier quota is spent only on real generations).
    """
    if not settings.LLM_ENABLED:
        return False
    cached = None if force else _cached()
    if settings.llm_provider == "openai":
        if not settings.LLM_API_KEY:
            return False
        return True if cached is None else cached
    if cached is not None:
        return cached
    ok = False
    try:
        with _client(HEALTH_TIMEOUT_SEC) as c:
            r = c.get("/api/tags")
            ok = r.status_code == 200 and _model_listed(r.json(), settings.OLLAMA_MODEL)
    except Exception as e:  # noqa: BLE001
        log.debug("Ollama probe failed: %s", e)
        ok = False
    _mark(ok)
    return ok


def _reasoning_effort() -> str | None:
    if settings.LLM_REASONING_EFFORT:
        return settings.LLM_REASONING_EFFORT
    # Gemini 2.5+ "thinks" by default, which would use up the small max_tokens budget.
    return "none" if "generativelanguage.googleapis.com" in settings.LLM_BASE_URL else None


def _openai_generate(c: httpx.Client, prompt: str, temperature: float, num_predict: int,
                     system: str | None) -> str | None:
    messages = ([{"role": "system", "content": system}] if system else []) + [{"role": "user", "content": prompt}]
    payload: dict[str, Any] = {"model": settings.LLM_MODEL, "messages": messages,
                               "temperature": temperature, "max_tokens": num_predict}
    effort = _reasoning_effort()
    if effort:
        payload["reasoning_effort"] = effort
    r = c.post("/chat/completions", json=payload)
    r.raise_for_status()
    choice = (r.json().get("choices") or [{}])[0]
    if choice.get("finish_reason") == "length":
        log.info("LLM output was cut off at max_tokens; using template")
        return None
    text = (choice.get("message") or {}).get("content")
    return text if isinstance(text, str) else None


def _ollama_generate(c: httpx.Client, prompt: str, temperature: float, num_predict: int,
                     system: str | None) -> str | None:
    payload: dict[str, Any] = {
        "model": settings.OLLAMA_MODEL,
        "prompt": prompt,
        "stream": False,
        "options": {"temperature": temperature, "num_predict": num_predict},
    }
    if system:
        payload["system"] = system
    r = c.post("/api/generate", json=payload)
    r.raise_for_status()
    text = r.json().get("response")
    return text if isinstance(text, str) else None


def llm_generate(prompt: str, temperature: float = 0.2, num_predict: int = 160,
                 system: str | None = None) -> str | None:
    """One non-streaming generation. Returns None on ANY failure (never raises)."""
    if not llm_available():
        return None
    provider = settings.llm_provider
    gen = _openai_generate if provider == "openai" else _ollama_generate
    try:
        with _client(settings.LLM_TIMEOUT_SEC) as c:
            text = gen(c, prompt, temperature, num_predict, system)
    except Exception as e:  # noqa: BLE001 — timeout, connection, 429 quota, bad JSON...
        status = getattr(getattr(e, "response", None), "status_code", None)
        log.info("LLM (%s) generate failed (%s%s); using template", provider, type(e).__name__,
                 f" {status}" if status else "")
        _mark(False)  # don't wait LLM_TIMEOUT_SEC again for the next ~30 s
        return None
    if provider == "openai" and text is not None:
        _mark(True)
    return text


# ---------------------------------------------------------------------------
# Validation
# ---------------------------------------------------------------------------

_LATIN_RUN = re.compile(r"[A-Za-z]+(?:[\s,.'’-]+[A-Za-z]+){2,}")


def clean_llm_text(text: str) -> str:
    t = text.strip()
    t = re.sub(r"^(?:\*\*)?(?:feedback|response|उत्तर|जवाब)\s*[:：]\s*", "", t, flags=re.I)
    t = t.strip().strip('"“”\'`').strip()
    t = re.sub(r"[*_#`]+", "", t)
    return re.sub(r"\s+", " ", t).strip()


def contains_number(text: str, n: int) -> bool:
    for form in {str(n), str(n).translate(_DEVANAGARI_DIGITS)}:
        if re.search(rf"(?<![0-9०-९]){re.escape(form)}(?![0-9०-९])", text):
            return True
    return False


def devanagari_ratio(text: str) -> float:
    deva = other = 0
    for ch in text:
        cp = ord(ch)
        if 0x0900 <= cp <= 0x097F:
            if ch in "।॥" or "०" <= ch <= "९":
                continue
            deva += 1
        elif ch.isalpha():
            other += 1
    letters = deva + other
    return deva / letters if letters else 0.0


def is_valid_hindi(text: str, required_number: int | None, max_words: int = MAX_WORDS) -> bool:
    if not text or not text.strip():
        return False
    if required_number is not None and not contains_number(text, required_number):
        return False
    if devanagari_ratio(text) < 0.7:
        return False
    if len(text.split()) > max_words:
        return False
    if _LATIN_RUN.search(text):
        return False
    return True


def _llm_or_none(prompt: str, required_number: int | None) -> str | None:
    raw = llm_generate(prompt, system=_SYSTEM)
    if raw is None:
        return None
    text = clean_llm_text(raw)
    if is_valid_hindi(text, required_number):
        return text
    log.info("LLM feedback rejected by validation; using template")
    return None


_SYSTEM = (
    "You write short spoken messages in very simple Hindi (Devanagari script only) for a "
    "parent in India who cannot read. You are warm and encouraging and never shame the child. "
    "You never invent or change numbers; you only use the numbers you are given."
)


# ---------------------------------------------------------------------------
# Attempt feedback
# ---------------------------------------------------------------------------

# Reading-language names as spoken to the parent.
LANG_NAME_HI = {"hi": "हिंदी", "en": "अंग्रेज़ी"}
LANG_NAME_EN = {"hi": "Hindi", "en": "English"}


def _lang_hi(language: str) -> str:
    return LANG_NAME_HI.get(language, LANG_NAME_HI["hi"])


def _lang_en(language: str) -> str:
    return LANG_NAME_EN.get(language, LANG_NAME_EN["hi"])


def _quote_words(words: list[str]) -> str:
    return " और ".join(f"'{w}'" for w in words)


def _difficult_sentence(words: list[str]) -> str:
    words = [w for w in words if w][:2]
    if not words:
        return "कोई भी शब्द मुश्किल नहीं लगा।"
    if len(words) == 1:
        return f"{_quote_words(words)} में थोड़ी दिक्कत हुई। कल इसे फिर पढ़ेंगे।"
    return f"{_quote_words(words)} में थोड़ी दिक्कत हुई। कल इन्हें फिर पढ़ेंगे।"


def _change_sentence(change_vs_last: int | None) -> str:
    if change_vs_last is None:
        return "यह पहली कोशिश थी, बहुत अच्छी शुरुआत!"
    if change_vs_last > 0:
        return f"पिछली बार से {change_vs_last} ज़्यादा, शाबाश!"
    if change_vs_last == 0:
        return "पिछली बार जितने ही, अच्छी कोशिश!"
    return "पिछली बार से थोड़े कम, कोई बात नहीं। रोज़ पढ़ने से और अच्छा होगा।"


def template_feedback(name: str, cwpm: int, change_vs_last: int | None,
                      difficult_words: list[str], band: str, streak_days: int = 0,
                      correct: int | None = None, language: str = "hi") -> str:
    name = (name or "").strip() or "बच्चे"
    if cwpm <= 0 or correct == 0:
        return (f"आज {name} की आवाज़ ठीक से सुनाई नहीं दी। कोई बात नहीं! "
                f"चलिए, एक बार फिर से ज़ोर से पढ़ते हैं।")
    parts = [f"आज {name} ने {_lang_hi(language)} में {cwpm} शब्द प्रति मिनट सही पढ़े।", _change_sentence(change_vs_last)]
    if band == "green":
        parts.append("बहुत बढ़िया, पढ़ाई बहुत अच्छी चल रही है!")
    if streak_days >= 3:
        parts.append(f"{streak_days} दिन से लगातार पढ़ाई हो रही है!")
    parts.append(_difficult_sentence(difficult_words))
    return " ".join(parts)


def _attempt_prompt(name: str, cwpm: int, change_vs_last: int | None, difficult_words: list[str],
                    band: str, streak_days: int, language: str = "hi") -> str:
    if change_vs_last is None:
        change = "This is the child's first reading (no previous score)."
    elif change_vs_last > 0:
        change = f"{change_vs_last} more correct words per minute than last time (improved)."
    elif change_vs_last == 0:
        change = "Same score as last time."
    else:
        change = f"{-change_vs_last} fewer correct words per minute than last time (a small dip; be gentle)."
    words = ", ".join(difficult_words[:3]) if difficult_words else "none"
    band_hi = {"green": "very good (green)", "yellow": "getting there (yellow)",
               "red": "needs more practice (red)"}.get(band, band)
    return (
        "Write feedback for the parent about today's reading.\n"
        f"- Child's name: {name}\n"
        f"- The child read a story in: {_lang_en(language)} (say '{_lang_hi(language)} में')\n"
        f"- Correct words per minute (CWPM) today: {cwpm}\n"
        f"- Change vs last time: {change}\n"
        f"- Words the child found difficult: {words}\n"
        f"- Level: {band_hi}\n"
        f"- Days in a row of practice: {streak_days}\n\n"
        "Rules:\n"
        "- 2 or 3 short, warm sentences in very simple Hindi, Devanagari script only, no English.\n"
        "- At most 40 words.\n"
        f"- You MUST say the number {cwpm} exactly, as 'शब्द प्रति मिनट'.\n"
        "- Mention up to 2 difficult words in quotes exactly as written (even if they are English words) "
        "and say we will practise them tomorrow.\n"
        "- Encouraging, never shaming. Do not invent any other numbers.\n"
        "- Output only the message, nothing else."
    )


def attempt_feedback_hi(name: str, cwpm: int, change_vs_last: int | None,
                        difficult_words: list[str], band: str, streak_days: int = 0,
                        correct: int | None = None, language: str = "hi") -> tuple[str, str]:
    """Return (Hindi text, "llm"|"template") feedback for one reading attempt.

    ``language`` is the READING language (what the child read); the feedback itself is Hindi.
    """
    difficult_words = list(difficult_words or [])
    if cwpm > 0 and correct != 0:
        try:
            text = _llm_or_none(
                _attempt_prompt(name, cwpm, change_vs_last, difficult_words, band, streak_days, language), cwpm)
        except Exception:  # noqa: BLE001
            text = None
        if text:
            return text, "llm"
    return (template_feedback(name, cwpm, change_vs_last, difficult_words, band, streak_days, correct, language),
            "template")


# ---------------------------------------------------------------------------
# English feedback (deterministic templates; for parents using the English app)
# ---------------------------------------------------------------------------

def _quote_words_en(words: list[str]) -> str:
    return " and ".join(f"'{w}'" for w in words)


def _difficult_sentence_en(words: list[str]) -> str:
    words = [w for w in words if w][:2]
    if not words:
        return "No word was difficult today."
    if len(words) == 1:
        return f"{_quote_words_en(words)} was a little tricky. We'll read it again tomorrow."
    return f"{_quote_words_en(words)} were a little tricky. We'll read them again tomorrow."


def _change_sentence_en(change_vs_last: int | None) -> str:
    if change_vs_last is None:
        return "This was the first reading — a great start!"
    if change_vs_last > 0:
        return f"That's {change_vs_last} more than last time, well done!"
    if change_vs_last == 0:
        return "The same as last time — good effort!"
    return "A little less than last time, and that's okay. Reading every day will help."


def template_feedback_en(name: str, cwpm: int, change_vs_last: int | None,
                         difficult_words: list[str], band: str, streak_days: int = 0,
                         correct: int | None = None, language: str = "hi") -> str:
    """English feedback for one attempt. ``language`` = what the child read."""
    name = (name or "").strip() or "your child"
    if cwpm <= 0 or correct == 0:
        return f"Today we couldn't hear {name} clearly. That's okay! Let's read aloud once more."
    parts = [f"Today {name} read {cwpm} {_lang_en(language)} words correctly per minute.",
             _change_sentence_en(change_vs_last)]
    if band == "green":
        parts.append("Excellent — reading is going really well!")
    if streak_days >= 3:
        parts.append(f"{streak_days} days of reading in a row!")
    parts.append(_difficult_sentence_en(list(difficult_words or [])))
    return " ".join(parts)


# ---------------------------------------------------------------------------
# Weekly summary
# ---------------------------------------------------------------------------

def _int(stats: dict, key: str) -> int:
    try:
        return int(stats.get(key) or 0)
    except (TypeError, ValueError):
        return 0


def template_weekly(name: str, weekly_stats: dict, streak_days: int,
                    top_difficult_words: Iterable[str], language: str = "hi") -> str:
    name = (name or "").strip() or "बच्चे"
    count = _int(weekly_stats, "count")
    if count == 0:
        return (f"इस हफ़्ते {name} ने अभी पढ़ना शुरू नहीं किया है। "
                f"चलिए, आज एक छोटी कहानी से शुरुआत करते हैं!")
    days = max(_int(weekly_stats, "days_practised"), 1)
    avg, best = _int(weekly_stats, "avg_cwpm"), _int(weekly_stats, "best_cwpm")
    if best <= 0:
        return (f"इस हफ़्ते {name} ने {days} दिन पढ़ने की कोशिश की, शाबाश! "
                f"चलिए, रोज़ थोड़ा-थोड़ा ज़ोर से पढ़ते हैं।")
    first, last = _int(weekly_stats, "first_cwpm"), _int(weekly_stats, "last_cwpm")
    parts = [
        f"इस हफ़्ते {name} ने {days} दिन {_lang_hi(language)} पढ़ने का अभ्यास किया।",
        f"औसतन {avg} शब्द प्रति मिनट सही पढ़े, सबसे अच्छा {best} रहा।",
    ]
    if count >= 2 and last > first:
        parts.append(f"हफ़्ते की शुरुआत से {last - first} ज़्यादा, शाबाश!")
    elif count >= 2 and last == first:
        parts.append("रफ़्तार एक जैसी रही, अच्छी कोशिश!")
    elif count >= 2:
        parts.append("कोई बात नहीं, रोज़ थोड़ा पढ़ने से रफ़्तार बढ़ेगी।")
    if streak_days >= 2:
        parts.append(f"{streak_days} दिन से लगातार पढ़ाई हो रही है!")
    words = [w for w in top_difficult_words if w][:2]
    if words:
        parts.append(f"{_quote_words(words)} का अभ्यास करते रहिए।")
    else:
        parts.append("ऐसे ही रोज़ पढ़ते रहिए।")
    return " ".join(parts)


def _weekly_prompt(name: str, weekly_stats: dict, streak_days: int, words: list[str],
                   language: str = "hi") -> str:
    return (
        "Write a short weekly summary for the parent about their child's reading this week.\n"
        f"- Child's name: {name}\n"
        f"- Reading language: {_lang_en(language)} (say '{_lang_hi(language)}')\n"
        f"- Readings this week: {_int(weekly_stats, 'count')}\n"
        f"- Days practised this week: {_int(weekly_stats, 'days_practised')}\n"
        f"- Average correct words per minute: {_int(weekly_stats, 'avg_cwpm')}\n"
        f"- Best correct words per minute: {_int(weekly_stats, 'best_cwpm')}\n"
        f"- First reading of the week: {_int(weekly_stats, 'first_cwpm')}, "
        f"latest: {_int(weekly_stats, 'last_cwpm')}\n"
        f"- Days in a row of practice: {streak_days}\n"
        f"- Words to keep practising: {', '.join(words) if words else 'none'}\n\n"
        "Rules:\n"
        "- 2 or 3 short, warm sentences in very simple Hindi, Devanagari script only, no English.\n"
        "- At most 45 words.\n"
        f"- You MUST say the average number {_int(weekly_stats, 'avg_cwpm')} exactly.\n"
        "- Encouraging, never shaming. Do not invent any other numbers.\n"
        "- Output only the message, nothing else."
    )


def weekly_summary_hi(name: str, weekly_stats: dict, streak_days: int,
                      top_difficult_words: Iterable[str], language: str = "hi") -> tuple[str, str]:
    words = [w for w in (top_difficult_words or []) if w][:3]
    if _int(weekly_stats or {}, "count") > 0 and _int(weekly_stats, "best_cwpm") > 0:
        try:
            text = _llm_or_none(_weekly_prompt(name, weekly_stats, streak_days, words, language),
                                _int(weekly_stats, "avg_cwpm"))
        except Exception:  # noqa: BLE001
            text = None
        if text:
            return text, "llm"
    return template_weekly(name, weekly_stats or {}, streak_days, words, language), "template"


def weekly_summary_en(name: str, weekly_stats: dict, streak_days: int,
                      top_difficult_words: Iterable[str], language: str = "hi") -> str:
    """Deterministic English weekly summary. ``language`` = the reading language summarised."""
    name = (name or "").strip() or "Your child"
    stats = weekly_stats or {}
    count = _int(stats, "count")
    lang = _lang_en(language)
    if count == 0:
        return f"{name} hasn't read in {lang} yet this week. Let's begin with a short story today!"
    days = max(_int(stats, "days_practised"), 1)
    day_word = "day" if days == 1 else "days"
    avg, best = _int(stats, "avg_cwpm"), _int(stats, "best_cwpm")
    if best <= 0:
        return (f"This week {name} tried reading {lang} on {days} {day_word}, well done! "
                f"Let's read aloud a little every day.")
    first, last = _int(stats, "first_cwpm"), _int(stats, "last_cwpm")
    parts = [
        f"This week {name} practised reading {lang} on {days} {day_word}.",
        f"On average {avg} words correctly per minute; the best was {best}.",
    ]
    if count >= 2 and last > first:
        parts.append(f"That's {last - first} more than at the start of the week, well done!")
    elif count >= 2 and last == first:
        parts.append("The speed stayed steady — good effort!")
    elif count >= 2:
        parts.append("That's okay — a little reading every day will build speed.")
    if streak_days >= 2:
        parts.append(f"{streak_days} days of reading in a row!")
    words = [w for w in (top_difficult_words or []) if w][:2]
    parts.append(f"Keep practising {_quote_words_en(words)}." if words else "Keep reading every day.")
    return " ".join(parts)
