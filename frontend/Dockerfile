# Padho Bolo — Next.js standalone server (node server.js) on port 3000. The whole app: pages,
# in-browser scoring/speech/storage, and the optional Gemini routes (app/api/ai/*).
#   docker build -t padho-bolo .            (from this folder)
# Runtime env (no rebuild needed): LLM_API_KEY (optional Gemini key), LLM_BASE_URL, LLM_MODEL.

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:22-alpine AS build
ENV NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-alpine AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD wget -qO- "http://127.0.0.1:${PORT}/api/frontend-health" >/dev/null || exit 1
CMD ["node", "server.js"]
