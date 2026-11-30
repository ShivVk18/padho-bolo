# Padho Bolo web app — Next.js 16 standalone server (node server.js) on port 3000.
# Build context = the REPO ROOT (the app imports ../contracts):
#   docker build -f frontend/Dockerfile -t padho-bolo-web .
#
# NEXT_PUBLIC_API_URL is inlined into the browser bundle at BUILD time:
#   http://localhost:8000 (default) → the browser calls that backend directly (backend CORS_ORIGINS must allow it)
#   /                               → same-origin /api; set BACKEND_URL too so Next proxies /api/* (HTTP + WebSocket)
#   "" (empty)                      → Browser mode: no backend at all
# BACKEND_URL is also read at build time (Next bakes rewrites into the build manifest).

FROM node:22-alpine AS deps
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:22-alpine AS build
ARG NEXT_PUBLIC_API_URL=http://localhost:8000
ARG BACKEND_URL=
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} \
    BACKEND_URL=${BACKEND_URL} \
    NEXT_OUTPUT=standalone \
    NEXT_TELEMETRY_DISABLED=1
WORKDIR /src
COPY contracts ./contracts
COPY --from=deps /src/frontend/node_modules ./frontend/node_modules
COPY frontend ./frontend
WORKDIR /src/frontend
RUN npm run build

FROM node:22-alpine AS runner
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
WORKDIR /app
# outputFileTracingRoot is the repo root, so the standalone tree mirrors it: server.js sits in frontend/.
COPY --from=build --chown=node:node /src/frontend/.next/standalone ./
COPY --from=build --chown=node:node /src/frontend/.next/static ./frontend/.next/static
COPY --from=build --chown=node:node /src/frontend/public ./frontend/public
USER node
WORKDIR /app/frontend
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD wget -qO- "http://127.0.0.1:${PORT}/api/frontend-health" >/dev/null || exit 1
CMD ["node", "server.js"]
