// Bundled sample dashboard + overview for demo mode (?demo=1): no backend needed.
import type { DashboardData, Overview, ReadingLanguage } from "@contracts/types";

function isoDaysAgo(days: number, today: Date): string {
  const d = new Date(today);
  d.setDate(d.getDate() - days);
  d.setHours(17, 30, 0, 0);
  return d.toISOString();
}

function ymd(days: number, today: Date): string {
  const d = new Date(today);
  d.setDate(d.getDate() - days);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

// days ago → (cwpm, accuracy)
const HISTORY: [number, number, number][] = [
  [26, 24, 0.78],
  [22, 27, 0.8],
  [18, 29, 0.83],
  [13, 31, 0.84],
  [11, 33, 0.86],
  [9, 34, 0.86],
  [6, 37, 0.88],
  [4, 39, 0.9],
  [2, 41, 0.91],
  [1, 42, 0.92],
  [0, 44, 0.93],
];

const WORDS: Record<ReadingLanguage, { word: string; times: number; mastered: boolean }[]> = {
  hi: [
    { word: "खिड़की", times: 4, mastered: false },
    { word: "बाज़ार", times: 3, mastered: false },
    { word: "बैठकर", times: 2, mastered: false },
    { word: "स्कूल", times: 2, mastered: true },
  ],
  en: [
    { word: "carried", times: 4, mastered: false },
    { word: "tomatoes", times: 3, mastered: false },
    { word: "balloons", times: 2, mastered: false },
    { word: "school", times: 2, mastered: true },
  ],
};

const PREVIEW: Record<ReadingLanguage, string> = {
  hi: "सोनू अपनी दादी के साथ बाज़ार गया…",
  en: "Sonu went to the market with his…",
};

export function demoDashboard(language: ReadingLanguage = "hi", name = "रिया", today: Date = new Date()): DashboardData {
  const band = (c: number) => (c >= 45 ? "green" : c >= 25 ? "yellow" : "red") as "green" | "yellow" | "red";
  const trend = HISTORY.map(([d, c]) => ({ date: isoDaysAgo(d, today), cwpm: c, band: band(c) }));
  const active = new Set(HISTORY.map(([d]) => d));
  const low = language === "hi" ? 45 : 30;
  const high = 60;
  const w = WORDS[language];
  return {
    language,
    child: { id: 1, name, grade: 2, avatar: "elephant", level: 2, progress_to_next: 2 / 3 },
    reading_health: {
      status: "growing",
      score: 68,
      summary_hi: `${name} की पढ़ाई अच्छी चल रही है और आगे बढ़ रही है। इस हफ़्ते 7 शब्द प्रति मिनट ज़्यादा।`,
      summary_en: `${name}'s reading is going well and growing. 7 more words per minute this week.`,
    },
    kpis: {
      latest_cwpm: 44,
      avg_cwpm_7d: 41,
      change_vs_prev_7d: 7,
      accuracy_7d: 0.91,
      streak_days: 3,
      total_attempts: HISTORY.length,
      minutes_read_7d: 4.5,
      words_mastered: 1,
    },
    cwpm_trend: trend,
    accuracy_trend: HISTORY.map(([d, , a]) => ({ date: isoDaysAgo(d, today), accuracy: a })),
    benchmark: {
      grade_target_low: low,
      grade_target_high: high,
      label_hi: `कक्षा 2 का लक्ष्य: ${low}–${high} शब्द प्रति मिनट`,
      label_en: `Class 2 goal: ${low}–${high} words per minute`,
    },
    difficult_words: w,
    error_mix: { wrong: 6, skipped: 3, check: 4, long_pauses: 2 },
    activity_calendar: Array.from({ length: 35 }, (_, i) => {
      const daysAgo = 34 - i;
      return { date: ymd(daysAgo, today), attempts: active.has(daysAgo) ? (daysAgo === 0 ? 2 : 1) : 0 };
    }),
    recent_attempts: HISTORY.slice(-5)
      .reverse()
      .map(([d, c, a], i) => ({
        attempt_id: 900 - i,
        date: isoDaysAgo(d, today),
        passage_preview: PREVIEW[language],
        cwpm: c,
        accuracy: a,
        band: band(c),
      })),
    next_steps_hi: [`'${w[0].word}', '${w[1].word}' शब्दों का अभ्यास करें।`, "एक ही कहानी दो बार पढ़ें, रफ़्तार बढ़ेगी।"],
    next_steps_en: [`Practise the words '${w[0].word}', '${w[1].word}'.`, "Read the same story twice to build speed."],
  };
}

export function demoOverview(language: ReadingLanguage = "hi", today: Date = new Date()): Overview {
  return {
    children: [
      { id: 1, name: "रिया", grade: 2, avatar: "elephant", reading_language: language, level: 2, last_cwpm: 44, trend: "up", health_status: "growing", health_score: 68, total_attempts: 11, last_active: isoDaysAgo(0, today) },
      { id: 2, name: "अमन", grade: 1, avatar: "lion", reading_language: "hi", level: 3, last_cwpm: 38, trend: "steady", health_status: "strong", health_score: 82, total_attempts: 15, last_active: isoDaysAgo(1, today) },
      { id: 3, name: "सना", grade: 3, avatar: "parrot", reading_language: "hi", level: 1, last_cwpm: 22, trend: "down", health_status: "needs_support", health_score: 31, total_attempts: 4, last_active: isoDaysAgo(6, today) },
      { id: 4, name: "करन", grade: 2, avatar: "rabbit", reading_language: "en", level: 1, last_cwpm: null, trend: "none", health_status: null, health_score: null, total_attempts: 0, last_active: null },
    ],
  };
}
