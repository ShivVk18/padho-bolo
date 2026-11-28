# Padho Bolo — 3-minute demo video script

**Setup before recording:** Docker stack running (`docker compose up`), phone connected over HTTPS (`cloudflared tunnel --url http://localhost:8080`), screen-mirroring the phone to the laptop, one child profile ("रिया", Class 2) with 3–4 previous attempts so the progress chart has data. Have `/?demo=1` open in a backup tab in case the mic or network fails. Use a child-safe reading — a team member or a consenting adult may read in place of a child; never show a real child's face.

| Time | On screen | Spoken (Hindi / English) |
| --- | --- | --- |
| **0:00 – 0:30** · The problem | Landing page `/about` hero, then scroll to the stats row (NIPUN Bharat, FLS 2022). | **EN:** "In India, a child's reading fluency — correct words per minute — is still checked with a stopwatch and paper. NIPUN Bharat wants Class 2 children reading 45 to 60 words a minute. But at home, many mothers can't read the screen themselves." <br>**HI:** "माँ मदद करना चाहती है, पर उसे पता नहीं चलता कि बच्चे ने सही पढ़ा या नहीं।" |
| **0:30 – 0:45** · Why existing tools miss this parent | "Why voice first?" section of the landing page. | **EN:** "Great AI reading tools exist — for schools, states and children. None of them talk to the parent. Padho Bolo does: every instruction and every result is spoken in simple Hindi." |
| **0:45 – 1:05** · Live demo: start | Phone home screen: big orange button, owl with speech bubble. Tap the button; the app speaks. | *(App speaks)* "आज की कहानी तैयार है। बच्चे को फ़ोन दीजिए और बटन दबाइए।" <br>**EN (voice-over):** "One button. No reading required." |
| **1:05 – 1:35** · Child reads | Read screen: Hindi passage in large type. Tap "शुरू करें"; owl switches to *listening*, sound-wave bar moves. Reader reads the passage aloud, deliberately stumbling on one word. Tap "रुकें". | **EN (voice-over, low):** "The child reads an original, class-level story. The audio goes to our own server — not to any third-party API." |
| **1:35 – 1:50** · Checking | Owl with magnifying glass, bouncing dots. | *(App speaks)* "जाँच हो रही है…" <br>**EN:** "Open-source Whisper transcribes locally. Then plain, tested code — not an AI model — compares every word and calculates the score. The audio is deleted right away." |
| **1:50 – 2:15** · Result (reward moment) | Big CWPM number in a coloured circle, floating badges ("+5 शब्द", "⭐ नया रिकॉर्ड"). Passage with words marked ✓ / dotted / wavy. App speaks feedback. | *(App speaks)* "आज रिया ने 42 शब्द प्रति मिनट सही पढ़े। कल से 5 ज़्यादा। 'खिड़की' में दिक्कत हुई। कल इसे फिर पढ़ेंगे।" <br>**EN:** "Colour plus icons, never colour alone — and the parent hears exactly what to practise tomorrow." |
| **2:15 – 2:40** · Progress | Progress screen: periwinkle line chart, star doodles on record days. Tap "इस हफ़्ते कैसा रहा?". | *(App speaks weekly summary.)* <br>**EN:** "Over a week, the parent hears whether reading is improving — no charts to read, unless she wants them." |
| **2:40 – 3:00** · Dependencies + launch plan | Terminal with `docker compose up`, then README "Where we use AI" table, then GitHub repo. | **EN:** "Everything is open-source and runs with one command — no API keys, no paid services. The LLM is optional; scores never come from it. Next: a Hindi-tuned IndicWhisper model, a pilot with an NGO partner and 20 families, and more Indian languages." <br>**HI:** "पढ़ो बोलो — बच्चा पढ़े, माँ सुने।" |

## Backup plan

- **Mic or network fails:** switch to the `/?demo=1` tab — the same flow with bundled sample data.
- **Backend still loading Whisper:** the app falls back to the browser's Web Speech API and the same scoring algorithm; mention this as a feature.

## Claims checklist (keep the video honest)

- Benchmarks (NIPUN Bharat, FLS 2022) are presented as **context**, not as product results.
- Quote cards on the landing page are labelled **illustrative** — don't present them as real feedback.
- Don't claim clinical or formal assessment accuracy; say "a guide for parents".
