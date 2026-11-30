# Padho Bolo — single-container demo for a Hugging Face Space (Docker SDK, free CPU).
# Build context = the assembled Space folder (see build-space.sh): backend/ frontend/ contracts/ start.sh.
# One container, two processes (start.sh):
#   Next.js standalone server  0.0.0.0:7860   (the Space's app_port; serves the app and proxies /api/*)
#   FastAPI (uvicorn)          127.0.0.1:8000 (private; reached only through the Next.js /api proxy,
#                                              HTTP and the live-reading WebSocket)
# Whisper (small + base) and the Piper Hindi voice are baked into the image, so a cold start downloads nothing.

FROM node:22-slim AS web
# Same-origin API: the browser calls /api, Next proxies it to FastAPI inside the container.
# Both values are read at build time (NEXT_PUBLIC_* is inlined; rewrites are baked into the build).
ENV NEXT_PUBLIC_API_URL=/ \
    BACKEND_URL=http://127.0.0.1:8000 \
    NEXT_OUTPUT=standalone \
    NEXT_TELEMETRY_DISABLED=1
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY contracts /src/contracts
COPY frontend/ ./
RUN npm run build

FROM python:3.11-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
# Node 22 runtime for the Next.js server (glibc build from the node:22-slim stage, same Debian base).
COPY --from=web /usr/local/bin/node /usr/local/bin/node

# Hugging Face runs Spaces as uid 1000.
RUN useradd -m -u 1000 user
WORKDIR /app
COPY backend/requirements.txt ./
RUN pip install -r requirements.txt
COPY backend/app ./app
# outputFileTracingRoot is the repo root, so server.js lives in web/frontend/ inside the standalone tree.
COPY --from=web /src/frontend/.next/standalone ./web
COPY --from=web /src/frontend/.next/static ./web/frontend/.next/static
COPY --from=web /src/frontend/public ./web/frontend/public
COPY start.sh ./start.sh

ENV HF_HOME=/app/models \
    TTS_DIR=/app/models/piper \
    TTS_CACHE_DIR=/tmp/tts-cache \
    DATABASE_URL=sqlite:////tmp/padho.db \
    WHISPER_MODEL=small \
    LIVE_WHISPER_MODEL=base \
    LIVE_WHISPER_MODEL_HI=small \
    LIVE_INTERVAL_SEC=3 \
    MAX_LIVE_SESSIONS=2 \
    LLM_ENABLED=true \
    TTS_PROVIDER=piper \
    NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=7860

# Bake the models into the image (faster cold starts on the free tier).
RUN python -c "from faster_whisper import WhisperModel; [WhisperModel(m, device='cpu', compute_type='int8') for m in ('small','base')]" \
 && python -c "from app import tts; tts._download_voice('hi_IN-priyamvada-medium'); tts._download_voice('en_US-amy-medium')" \
 && chmod +x /app/start.sh \
 && chown -R user:user /app
USER user
EXPOSE 7860
CMD ["/app/start.sh"]
