// Bundled demo data: lets the demo run with no backend and no microphone.
// The demo follows the selected reading language (Hindi or English).
import type { AssessResult, Child, Passage, Progress, ReadingLanguage, WordResult } from "@contracts/types";
import { feedbackEn, feedbackHi, weeklySummary } from "@/lib/feedback";
import { tokenise } from "@/lib/scoring";
import { LOCAL_PASSAGES } from "./passages";

const DEMO_NAME = "रिया";

export function demoChild(language: ReadingLanguage = "hi"): Child {
  return {
    id: 1,
    name: DEMO_NAME,
    grade: 2,
    avatar: "elephant",
    reading_language: language,
    created_at: "2026-11-20T09:00:00Z",
  };
}

const PASSAGE_ID: Record<ReadingLanguage, number> = { hi: 201, en: 1201 };

export function demoPassage(language: ReadingLanguage = "hi"): Passage {
  return LOCAL_PASSAGES.find((p) => p.id === PASSAGE_ID[language])!;
}

/** Milliseconds the Read screen pretends to listen in demo mode (scripted highlighting runs over it). */
export const DEMO_LISTEN_MS = 5000;
/** Milliseconds the checking screen "works" in demo mode. */
export const DEMO_CHECK_MS = 1800;
/** Route id of the bundled demo result (contracts/routes.md). */
export const DEMO_ATTEMPT_ID = "demo-1";

/** A few realistic slips per language (word → status / what was heard). */
const MARKS: Record<ReadingLanguage, Record<string, Omit<WordResult, "word">>> = {
  hi: {
    बाज़ार: { status: "check", heard: "बाजर" },
    खिड़की: { status: "wrong", heard: "खड़ी" },
    बैठकर: { status: "skipped" },
  },
  en: {
    tomatoes: { status: "check", heard: "tomatos" },
    carried: { status: "wrong", heard: "carry" },
    balloons: { status: "skipped" },
  },
};

const DURATION: Record<ReadingLanguage, number> = { hi: 36, en: 40 };
const PREVIOUS: Record<ReadingLanguage, number[]> = { hi: [31, 34, 33, 38, 42], en: [24, 27, 29, 31, 33] };

function wordsFor(language: ReadingLanguage): WordResult[] {
  return tokenise(demoPassage(language).text).map((w) => ({
    word: w,
    ...(MARKS[language][w] ?? { status: "correct" as const, heard: w }),
  }));
}

function stats(language: ReadingLanguage) {
  const words = wordsFor(language);
  const correct = words.filter((w) => w.status === "correct").length;
  const cwpm = Math.floor(correct / (DURATION[language] / 60) + 0.5);
  return { words, correct, cwpm };
}

function bandOf(c: number, language: ReadingLanguage): Progress["attempts"][number]["band"] {
  const [lo, hi] = language === "en" ? [30, 60] : [25, 45];
  return c >= hi ? "green" : c >= lo ? "yellow" : "red";
}

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(18, 0, 0, 0);
  return d.toISOString();
}

export function demoResult(language: ReadingLanguage = "hi"): AssessResult {
  const { words, correct, cwpm } = stats(language);
  const difficult = Object.keys(MARKS[language]);
  const fb = { name: DEMO_NAME, result: { cwpm, correct, difficult_words: difficult }, changeVsLast: 5, readingLanguage: language };
  return {
    attempt_id: 999,
    language,
    transcript: words
      .filter((w) => w.heard)
      .map((w) => w.heard)
      .join(" "),
    word_results: words,
    insertions: 0,
    correct,
    total: words.length,
    cwpm,
    accuracy: Math.floor((correct / words.length) * 1000 + 0.5) / 1000,
    duration_sec: DURATION[language],
    long_pauses: [],
    difficult_words: difficult,
    band: bandOf(cwpm, language),
    change_vs_last: 5,
    feedback_text_hi: feedbackHi(fb),
    feedback_text_en: feedbackEn(fb),
    feedback_source: "template",
  };
}

export function demoProgress(includeToday: boolean, language: ReadingLanguage = "hi"): Progress {
  const { cwpm } = stats(language);
  const previous = [...PREVIOUS[language], cwpm - 5];
  const all = includeToday ? [...previous, cwpm] : previous;
  const attempts = all.map((c, i) => ({
    attempt_id: includeToday && i === all.length - 1 ? 999 : 900 + i,
    started_at: daysAgo(all.length - 1 - i + (includeToday ? 0 : 1)),
    language,
    cwpm: c,
    accuracy: 0.9,
    band: bandOf(c, language),
  }));
  return {
    language,
    attempts,
    weekly_summary_hi: weeklySummary("hi", DEMO_NAME, attempts),
    weekly_summary_en: weeklySummary("en", DEMO_NAME, attempts),
    streak_days: all.length,
    best_cwpm: Math.max(...all),
  };
}

/**
 * Scripted live highlighting for the demo: every word is "read" in turn over DEMO_LISTEN_MS
 * (minus a short tail); the result's wrong/skipped words get the gentle live "wrong" mark.
 */
export function demoLiveScript(
  language: ReadingLanguage = "hi",
  durationMs = DEMO_LISTEN_MS,
): { atMs: number; index: number; status: "correct" | "wrong" }[] {
  const words = wordsFor(language);
  const span = Math.max(0, durationMs - 600);
  const step = words.length ? span / words.length : 0;
  return words.map((w, i) => ({
    atMs: Math.round(300 + i * step),
    index: i,
    status: w.status === "wrong" || w.status === "skipped" ? "wrong" : "correct",
  }));
}
