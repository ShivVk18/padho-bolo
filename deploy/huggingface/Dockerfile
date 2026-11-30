# Padho Bolo on a Hugging Face Space (Docker SDK, free CPU): the same Next.js image, on port 7860.
# Build context = the frontend/ folder copied into the Space repo root (see README.md here).
# Optional: add a Space secret GEMINI_API_KEY (Gemini) for AI-phrased feedback and new stories.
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

FROM node:22-alpine
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=7860
WORKDIR /app
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 7860
CMD ["node", "server.js"]
