"""Minimal, fast Piper TTS API for Hindi & English."""

from collections import OrderedDict
import io
import os
import re
from pathlib import Path
import threading
import wave

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import Response
from piper import PiperVoice
from piper import voice as piper_voice
from piper.config import SynthesisConfig
from piper.phonemize_espeak import EspeakPhonemizer

VOICE_DIR = Path(os.getenv("VOICE_DIR", Path(__file__).parent / "data" / "voices"))
VOICE_FILES = {
    "hi": os.getenv("PIPER_VOICE_HI", "hi_IN-priyamvada-medium.onnx"),
    "en": os.getenv("PIPER_VOICE_EN", "en_US-amy-medium.onnx"),
}
CACHE_MAX = 500

app = FastAPI(title="padho-bolo-tts")
_voices: dict[str, PiperVoice] = {}
_cache: OrderedDict[tuple[str, float, str], bytes] = OrderedDict()
_lock = threading.Lock()


LATIN_RUN = re.compile(r"[A-Za-z]+(?:['’][A-Za-z]+)*(?:\s+[A-Za-z]+(?:['’][A-Za-z]+)*)*")
QUOTED_LATIN = re.compile(r"['‘’\"“”]([A-Za-z][A-Za-z\s'’]*?)['‘’\"“”]")


# English phonemes → the sounds this Hindi voice was trained on (how an Indian speaker says English words:
# measured from the voice's own phonemes for रेन, बोट, बर्ड, वॉटर, …). Longest first.
EN_TO_HI = [
    ("tʃ", "c"), ("dʒ", "ɟ"), ("ʧ", "c"), ("ʤ", "ɟ"),
    ("eɪ", "eː"), ("oʊ", "oː"), ("aɪ", "aːɪ"), ("aʊ", "aːʊ"), ("ɔɪ", "ɔɪ"),
    ("ɜː", "ʌɾ"), ("ɝ", "ʌɾ"), ("ɚ", "əɾ"), ("ɑː", "aː"), ("ɔː", "ɔ"),
    ("t", "ʈ"), ("d", "ɖ"), ("θ", "tʰ"), ("ð", "d"),
    ("ɹ", "ɾ"), ("w", "ʋ"), ("v", "ʋ"), ("ŋ", "n"), ("ʒ", "z"),
    ("æ", "ɛː"), ("ɑ", "aː"), ("ɐ", "ə"), ("ᵻ", "ɪ"), ("ɬ", "l"), ("x", "k"),
]


def english_ipa_for_hindi_voice(ipa: str) -> str:
    for a, b in EN_TO_HI:
        ipa = ipa.replace(a, b)
    return ipa


def english_in_hindi(voice: PiperVoice, text: str) -> str:
    """English words inside Hindi text ("'boat' और 'rain'"): the Hindi voice would spell them as Hindi
    ("rain" → "when"), so give it their English pronunciation as raw phonemes ([[ … ]]); same voice."""
    if not LATIN_RUN.search(text):
        return text
    text = QUOTED_LATIN.sub(r"\1", text)

    def to_phonemes(m: re.Match[str]) -> str:
        # espeak's voice is global: use piper's own lock and phonemizer.
        with piper_voice._ESPEAK_PHONEMIZER_LOCK:
            if piper_voice._ESPEAK_PHONEMIZER is None:
                piper_voice._ESPEAK_PHONEMIZER = EspeakPhonemizer(voice.espeak_data_dir)
            sentences = piper_voice._ESPEAK_PHONEMIZER.phonemize("en-us", m.group(0))
        ipa = english_ipa_for_hindi_voice("".join("".join(p) for p in sentences).strip(" ."))
        return f"[[ {ipa} ]]" if ipa else m.group(0)

    return LATIN_RUN.sub(to_phonemes, text)


def _get_voice(lang: str) -> PiperVoice:
    if lang in _voices:
        return _voices[lang]
    with _lock:
        if lang in _voices:
            return _voices[lang]
        path = VOICE_DIR / VOICE_FILES[lang]
        if not path.exists() and lang == "en":
            # Fallback to the Hindi voice if the English ONNX file hasn't been downloaded locally.
            path = VOICE_DIR / VOICE_FILES["hi"]
        if not path.exists():
            raise HTTPException(status_code=503, detail=f"missing_voice:{path.name}")
        _voices[lang] = PiperVoice.load(str(path))
        return _voices[lang]


@app.on_event("startup")
def _warm() -> None:
    for lang in ("hi", "en"):
        try:
            _get_voice(lang)
        except HTTPException:
            pass


@app.get("/health")
def health() -> dict[str, object]:
    return {"status": "ok", "voices": list(_voices.keys())}


@app.get("/tts")
def tts(
    text: str = Query(..., min_length=1, max_length=1200),
    lang: str = Query("hi"),
    speed: float = Query(1.0, ge=0.5, le=2.0),
) -> Response:
    clean = " ".join(text.split())
    if not clean:
        raise HTTPException(status_code=400, detail="empty_text")
    target = "en" if lang == "en" else "hi"
    norm_speed = round(speed, 2)
    key = (target, norm_speed, clean)
    if key in _cache:
        _cache.move_to_end(key)
        wav = _cache[key]
    else:
        voice = _get_voice(target)
        buf = io.BytesIO()
        cfg = SynthesisConfig(length_scale=1.0 / norm_speed)
        spoken = english_in_hindi(voice, clean) if target == "hi" else clean
        with wave.open(buf, "wb") as wf:
            voice.synthesize_wav(spoken, wf, syn_config=cfg)
        wav = buf.getvalue()
        with _lock:
            _cache[key] = wav
            _cache.move_to_end(key)
            if len(_cache) > CACHE_MAX:
                _cache.popitem(last=False)
    return Response(
        content=wav,
        media_type="audio/wav",
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )
