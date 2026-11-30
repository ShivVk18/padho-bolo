# Padho Bolo — 3-minute demo video script

**Setup before recording:** Docker stack running and built for one origin so the phone can reach the API through the web app (`NEXT_PUBLIC_API_URL=/ BACKEND_URL=http://backend:8000 docker compose up --build` → http://localhost:3000; the first start pre-downloads the Whisper models), phone connected over HTTPS (`cloudflared tunnel --url http://localhost:3000` — mic and the live WebSocket need `https`/`wss`), screen-mirroring the phone to the laptop. One child profile ("रिया", Class 2) with **two** green, ≥ 90 %-accurate readings already at level 1, so the reading in the video triggers the level-up (3 in a row), and a few older readings so the dashboard has a trend. Have `/?demo=1` (it redirects to `/home?demo=1`) open in a backup tab in case the mic or network fails. A team member or a consenting adult may read in place of a child; never show a real child's face.

Target: **under 3 minutes**, live part ≈ 2 minutes.

| Time | On screen | Spoken (Hindi / English) |
| --- | --- | --- |
| **0:00 – 0:20** · The problem | Landing page `/` hero, stats row (NIPUN Bharat, FLS 2022). | **EN:** "In India, a child's reading fluency is still checked with a stopwatch and paper. At home, many mothers can't read the screen themselves." <br>**HI:** "माँ मदद करना चाहती है, पर उसे पता नहीं चलता कि बच्चे ने सही पढ़ा या नहीं।" |
| **0:20 – 0:35** · One button | Phone `/home`: big orange button, owl bubble, level path (⭐ level 1, 2 of 3 steps filled), "आज: 1 कहानी + N शब्द अभ्यास". Tap "आज की कहानी पढ़ें"; the app speaks. | *(App)* "आज की कहानी तैयार है। बच्चे को फ़ोन दीजिए और बटन दबाइए।" <br>**EN:** "One button. No reading required from the parent." |
| **0:35 – 1:05** · **Live highlighting** | `/read/:id`: passage in large type. Tap "शुरू करें"; owl *listening*, sound-wave moves. As the reader reads, words turn green one after another and the cursor moves along; one deliberately misread word turns red. Tap "रुकें" (or stay silent 4 s — it stops itself). | **EN (low):** "The app follows along live: a fast local Whisper model highlights each word as it's read. That's only for guidance — the score comes next, from a bigger model and plain code." |
| **1:05 – 1:15** · Checking | Owl with magnifying glass. | *(App)* "जाँच हो रही है…" <br>**EN:** "The whole reading is transcribed again with the main model, then deterministic code — not AI — scores every word. The audio never touches the disk." |
| **1:15 – 1:40** · Result → **level-up** | Full-screen celebration: "बधाई हो! रिया अब लेवल 2 पर है!" with confetti; tap to close. Then the CWPM circle (green), "+N शब्द" badge, words marked ✓ / dotted / wavy; feedback is spoken. | *(App)* "बधाई हो! रिया अब लेवल 2 पर है!" … "आज रिया ने … शब्द प्रति मिनट सही पढ़े।" <br>**EN:** "Three strong readings in a row unlock the next level — longer stories, more conjuncts." |
| **1:40 – 2:05** · **Practice** | Tap "अभ्यास" (bottom nav). One word per card: the app says the word; tap the mic, the child says it; big green tick. | *(App)* "शाबाश! 'खिड़की' बिल्कुल सही।" <br>**EN:** "Tricky words become a 30-second game. Three correct in a row and the word is mastered." |
| **2:05 – 2:35** · **Dashboard health ring** | Tap "प्रगति": the reading-health ring fills (green/amber/pink + owl mood), summary is spoken. Scroll: KPI tiles (speed, ▲ change, accuracy, 🔥 streak), speed chart with the shaded Class 2 goal band (45–60), 5-week calendar, next steps. Tap a KPI speaker. | *(App)* "रिया की पढ़ाई अच्छी चल रही है। इस हफ़्ते … शब्द प्रति मिनट ज़्यादा।" <br>**EN:** "A transparent score: speed against the class goal, accuracy, trend and consistency — and every number can be heard, not just read." |
| **2:35 – 2:55** · Open + honest | Settings → server status panel (Whisper `small` ready, live `hi:small, en:base`, LLM optional, DB OK). Then terminal `docker compose up` and the README "Where we use AI" table. | **EN:** "Everything is open-source and local: no API keys, no paid services. The LLM is optional and never touches a score. Next: a Hindi-tuned IndicWhisper model and a pilot with 20 families." <br>**HI:** "पढ़ो बोलो — बच्चा पढ़े, माँ सुने।" |

## Backup plan

- **Mic or network fails:** switch to the `/?demo=1` tab (→ `/home?demo=1`) — the same flow with bundled sample data.
- **Whole stack down:** the Vercel build (Browser mode, no backend) runs the same flow in the browser; image and model credits are at `/credits`.
- **Backend still loading Whisper:** the app falls back to the browser's Web Speech API and the same scoring algorithm; mention this as a feature.
- **WebSocket blocked (no live highlighting):** the app records anyway and uploads the same audio to `POST /api/assess`; the result is identical, just without live highlighting.
- **Level-up didn't trigger:** the reading wasn't green with ≥ 90 % accuracy. Carry on — the level path still shows progress; mention the rule ("3 in a row").

## Claims checklist (keep the video honest)

- Benchmarks (NIPUN Bharat, FLS 2022) are presented as **context**, not as product results.
- Quote cards on the landing page are labelled **illustrative** — don't present them as real feedback.
- Don't claim clinical or formal assessment accuracy; say "a guide for parents".
- The reading-health ring is a simple documented heuristic (README), not a validated test.
- Live highlighting is guidance only; say so if a word lights up wrongly.
