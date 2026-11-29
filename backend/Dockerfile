# Padho Bolo backend — FastAPI + faster-whisper (CPU). Build context: ./backend
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    HF_HOME=/models \
    DATABASE_URL=sqlite:////data/padho.db \
    WHISPER_MODEL=small \
    LIVE_WHISPER_MODEL=base \
    LIVE_WHISPER_MODEL_HI=small \
    PORT=8000

RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists

WORKDIR /app

COPY requirements.txt ./
RUN pip install -r requirements.txt

COPY app ./app

# Non-root user; /models (Whisper/HF cache) and /data (SQLite) are named volumes.
RUN useradd --create-home --uid 10001 padho \
    && mkdir -p /models /data \
    && chown -R padho:padho /models /data /app
USER padho

VOLUME ["/models", "/data"]
EXPOSE 8000

# /api/health is always 200 while the process is up (Whisper may still be loading).
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD python -c "import os,urllib.request; urllib.request.urlopen('http://127.0.0.1:%s/api/health' % os.environ.get('PORT','8000'), timeout=4)" || exit 1

# PORT lets the same image run on Hugging Face Spaces (set PORT=7860 there).
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT}"]
