---
title: Padho Bolo
emoji: 🦉
colorFrom: yellow
colorTo: indigo
sdk: docker
app_port: 7860
pinned: false
short_description: Voice-first Hindi reading coach for parents
---

# पढ़ो बोलो · Padho Bolo — demo

A voice-first Hindi reading coach for parents who can't read: a child reads a short story aloud, the app
follows along live, scores every word with deterministic code and speaks the result in simple Hindi.

**Try it:** open the Space → "Try the demo" → create an account → add a child → read. Allow the microphone.
`/?demo=1` shows the whole flow with sample data and no microphone.

This is a demo on a free, shared CPU: checking a reading takes a little longer than on a dedicated server, the
Space sleeps when idle (the first visit wakes it in about a minute), and data is reset when it restarts.
Children's audio is never stored.

Under the hood: one container runs the Next.js web app on port 7860 and the FastAPI backend on
127.0.0.1:8000; Next proxies `/api` (including the live-reading WebSocket) to it.

**Optional AI wording:** add a Space secret `LLM_API_KEY` (a free Gemini key from Google AI Studio) and
feedback and new stories are phrased by Gemini. Without it the app uses its built-in Hindi templates.
