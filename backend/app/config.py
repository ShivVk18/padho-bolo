"""Runtime configuration (Agent 2).

Every value has a safe default, so the app runs with NO .env file, API keys or
secrets. Any field can be overridden with an environment variable of the same
name, e.g. ``WHISPER_MODEL=base uvicorn app.main:app``.
"""
from __future__ import annotations

from typing import Optional

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

VERSION = "0.4.0"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=None, extra="ignore", case_sensitive=True)

    # --- Speech recognition (faster-whisper) ---------------------------------
    # WHISPER_MODEL is either a faster-whisper model size/name ("tiny", "base",
    # "small", "medium", "large-v3", or a Hugging Face repo id) OR a local path
    # to a CTranslate2 model directory. To use a Hindi-tuned IndicWhisper
    # checkpoint (AI4Bharat Vistaar), convert it once with
    #   ct2-transformers-converter --model <hf-checkpoint> --output_dir ./models/indicwhisper-hi \
    #       --copy_files tokenizer.json preprocessor_config.json --quantization int8
    # and set WHISPER_MODEL=./models/indicwhisper-hi
    WHISPER_MODEL: str = "small"
    WHISPER_DEVICE: str = "cpu"
    WHISPER_COMPUTE: str = "int8"
    WHISPER_DOWNLOAD_ROOT: Optional[str] = None  # optional model cache dir
    ASR_PRELOAD: bool = True  # load Whisper in the background at startup (tests set False)
    # ASR_MOCK=1 (CI / E2E only): no model is loaded; transcripts are scripted from the
    # expected text (see app.asr.mock_words). Never enable in production.
    ASR_MOCK: bool = False

    # --- Real-time reading (WS /api/ws/read; contracts/ws-protocol.md) --------------
    LIVE_ENABLED: bool = True
    LIVE_WHISPER_MODEL: str = "base"  # fast model for live highlighting only (never scores) — English
    # Hindi live model: "base" writes Hindi speech in Latin/Urdu script, so live highlighting
    # can't follow a Devanagari passage. "small" (= the default WHISPER_MODEL) reuses the main
    # model instance (no extra RAM) at ~1.5 s per 6 s window on a laptop CPU. "" = use LIVE_WHISPER_MODEL.
    LIVE_WHISPER_MODEL_HI: str = "small"
    LIVE_INTERVAL_SEC: float = 1.5
    LIVE_WINDOW_SEC: float = 6.0
    MAX_LIVE_SESSIONS: int = 3
    WS_IDLE_TIMEOUT_SEC: float = 30.0
    WS_START_TIMEOUT_SEC: float = 10.0
    SILENCE_STOP_SEC: float = 4.0

    # --- Optional LLM: local Ollama or any OpenAI-compatible API ---------------
    # auto: the hosted API if LLM_API_KEY is set, else local Ollama. The LLM only *phrases* text;
    # every output is validated and falls back to templates, so no provider is ever required.
    LLM_PROVIDER: str = "auto"  # auto | ollama | openai
    OLLAMA_URL: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "qwen2.5:3b"
    # OpenAI-compatible chat API (/chat/completions). Defaults point at Google Gemini; for others set e.g.
    #   Groq:       LLM_BASE_URL=https://api.groq.com/openai/v1        LLM_MODEL=llama-3.3-70b-versatile
    #   OpenRouter: LLM_BASE_URL=https://openrouter.ai/api/v1          LLM_MODEL=<model id>
    LLM_API_KEY: Optional[str] = None
    LLM_BASE_URL: str = "https://generativelanguage.googleapis.com/v1beta/openai"
    LLM_MODEL: str = "gemini-2.5-flash"
    # Sent as `reasoning_effort` when set. Empty = "none" for Gemini (thinking would eat the short
    # token budget), omitted for other providers.
    LLM_REASONING_EFFORT: Optional[str] = None
    LLM_ENABLED: bool = True
    LLM_TIMEOUT_SEC: float = 8.0

    # --- Accounts (v4) --------------------------------------------------------------
    # Parent accounts protect children's data. Tests / single-device kiosks may set AUTH_REQUIRED=false.
    AUTH_REQUIRED: bool = True
    SESSION_DAYS: int = 60

    # --- Spoken messages (v4 TTS) ---------------------------------------------------
    # auto: Sarvam Bulbul if SARVAM_API_KEY is set, else local Piper (no key), else the browser's voice.
    TTS_PROVIDER: str = "auto"  # auto | piper | sarvam | none
    TTS_VOICE_HI: str = "hi_IN-priyamvada-medium"  # female Hindi Piper voice (dataset CC BY-NC-SA 4.0)
    TTS_VOICE_EN: str = "en_US-amy-medium"
    TTS_DIR: str = "./data/voices"
    TTS_CACHE_DIR: str = "./data/tts-cache"
    SARVAM_API_KEY: Optional[str] = None  # optional; never required
    SARVAM_SPEAKER: str = "anushka"
    SARVAM_MODEL: str = "bulbul:v2"

    # --- Storage ----------------------------------------------------------------
    DATABASE_URL: str = "sqlite:///./data/padho.db"

    # --- HTTP -------------------------------------------------------------------
    # Comma-separated list of allowed origins, or "*".
    CORS_ORIGINS: str = "*"
    # Single-container demo (e.g. a Hugging Face Space): serve the built web app from this folder too.
    FRONTEND_DIR: Optional[str] = None

    # --- Audio limits -----------------------------------------------------------
    MAX_AUDIO_SEC: float = 90.0
    MAX_AUDIO_BYTES: int = 10 * 1024 * 1024

    VERSION: str = VERSION

    @field_validator("WHISPER_DOWNLOAD_ROOT", "SARVAM_API_KEY", "LLM_API_KEY", "LLM_REASONING_EFFORT",
                     mode="before")
    @classmethod
    def _empty_to_none(cls, v):
        return v or None

    @property
    def llm_provider(self) -> str:
        """The provider actually used: "openai" or "ollama"."""
        p = (self.LLM_PROVIDER or "auto").strip().lower()
        if p in ("openai", "ollama"):
            return p
        return "openai" if self.LLM_API_KEY else "ollama"

    @property
    def llm_model(self) -> str:
        return self.LLM_MODEL if self.llm_provider == "openai" else self.OLLAMA_MODEL

    @property
    def cors_origins_list(self) -> list[str]:
        items = [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]
        return items or ["*"]


settings = Settings()
