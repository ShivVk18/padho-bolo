# Padho Bolo — single-container demo for a Hugging Face Space (Docker SDK, free CPU).
# Build context = the assembled Space folder (see build-space.sh): backend/ frontend/ contracts/.
# Whisper (small + base) and the Piper Hindi voice are baked into the image, so a cold start downloads nothing.

FROM node:22-alpine AS web
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY contracts /src/contracts
COPY frontend/ ./
# Same-origin API (/api) — the backend serves this build.
RUN npm run build

FROM python:3.11-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*

# Hugging Face runs Spaces as uid 1000.
RUN useradd -m -u 1000 user
WORKDIR /app
COPY backend/requirements.txt ./
RUN pip install -r requirements.txt
COPY backend/app ./app
COPY --from=web /src/frontend/dist ./web

ENV HF_HOME=/app/models \
    TTS_DIR=/app/models/piper \
    TTS_CACHE_DIR=/tmp/tts-cache \
    DATABASE_URL=sqlite:////tmp/padho.db \
    FRONTEND_DIR=/app/web \
    WHISPER_MODEL=small \
    LIVE_WHISPER_MODEL=base \
    LIVE_WHISPER_MODEL_HI=small \
    LIVE_INTERVAL_SEC=3 \
    MAX_LIVE_SESSIONS=2 \
    LLM_ENABLED=false \
    TTS_PROVIDER=piper \
    PORT=7860

# Bake the models into the image (faster cold starts on the free tier).
RUN python -c "from faster_whisper import WhisperModel; [WhisperModel(m, device='cpu', compute_type='int8') for m in ('small','base')]" \
 && python -c "from app import tts; tts._download_voice('hi_IN-priyamvada-medium'); tts._download_voice('en_US-amy-medium')" \
 && chown -R user:user /app
USER user
EXPOSE 7860
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT}"]
