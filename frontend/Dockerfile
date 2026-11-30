# Padho Bolo — Next.js standalone server (node server.js) on port 3000. The whole app: pages,
# in-browser scoring/speech/storage, the Kokoro voice (/api/tts) and the optional Gemini routes.
#   docker build -t padho-bolo .            (from this folder)
# Runtime env (no rebuild needed): GEMINI_API_KEY (optional), GEMINI_MODEL, GEMINI_THINKING_LEVEL.
# Debian (glibc) rather than Alpine: the voice model runs on onnxruntime-node, which needs glibc.

FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# The Kokoro voice model (~92 MB) in its own stage: cached, so code changes don't download it again.
FROM node:22-bookworm-slim AS model
ENV TTS_MODEL_DIR=/app/tts-models
WORKDIR /app
COPY scripts/fetch-tts-model.mjs ./scripts/
RUN node scripts/fetch-tts-model.mjs

FROM node:22-bookworm-slim AS build
ENV NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1 TTS_MODEL_DIR=/app/tts-models
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000 \
    TTS_MODEL_DIR=/app/tts-models TTS_CACHE_DIR=/tmp/padho-bolo-tts/clips
WORKDIR /app
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/tts-voices ./tts-voices
# Baked in: the container never downloads the model.
COPY --from=model --chown=node:node /app/tts-models ./tts-models
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/frontend-health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
