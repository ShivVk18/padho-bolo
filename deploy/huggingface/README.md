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
follows along, scores every word with deterministic code in the browser and speaks the result in simple Hindi.

**Try it:** open the Space → "Try the demo" → add a child → read. Allow the microphone. Use Chrome.
`/?demo=1` shows the whole flow with sample data and no microphone.

The Space runs one Next.js container on port 7860. Each visitor's data stays in their own browser
(IndexedDB); children's audio is never stored or uploaded.

**Deploy:** create a Docker Space, copy the contents of `frontend/` into the Space repo root together with
this `Dockerfile` and `README.md` (they replace the frontend's own), then push.

**Optional AI wording:** add a Space secret `GEMINI_API_KEY` (a free Gemini key from Google AI Studio) and
feedback and new stories are phrased by Gemini. Without it the app uses its built-in Hindi templates.
