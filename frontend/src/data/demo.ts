// Bundled demo data: lets the demo run with no backend and no microphone.
import type { AssessResult, Child, Passage, Progress, WordResult } from "@contracts/types";
import { feedbackHi } from "@/lib/feedback";
import { LOCAL_PASSAGES } from "./passages";

export const DEMO_CHILD: Child = {
  id: 1,
  name: "रिया",
  grade: 2,
  avatar: "elephant",
  created_at: "2026-11-20T09:00:00Z",
};

export const DEMO_PASSAGE: Passage = LOCAL_PASSAGES.find((p) => p.id === 201)!;

/** Seconds the Read screen pretends to listen in demo mode. */
export const DEMO_LISTEN_MS = 5000;

const MARKS: Record<string, Omit<WordResult, "word">> = {
  बाज़ार: { status: "check", heard: "बाजर" },
  खिड़की: { status: "wrong", heard: "खड़ी" },
  बैठकर: { status: "skipped" },
};

const words: WordResult[] = DEMO_PASSAGE.text
  .replace(/[।,.?!]/g, " ")
  .split(/\s+/)
  .filter(Boolean)
  .map((w) => ({ word: w, ...(MARKS[w] ?? { status: "correct", heard: w }) }));

const correct = words.filter((w) => w.status === "correct").length;
const DURATION = 36;
const cwpm = Math.floor(correct / (DURATION / 60) + 0.5);

const PREVIOUS = [31, 34, 33, 38, 42, cwpm - 5];

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(18, 0, 0, 0);
  return d.toISOString();
}

export function demoResult(): AssessResult {
  const difficult = ["बाज़ार", "खिड़की", "बैठकर"];
  return {
    attempt_id: 999,
    transcript: words.filter((w) => w.heard).map((w) => w.heard).join(" "),
    word_results: words,
    insertions: 0,
    correct,
    total: words.length,
    cwpm,
    accuracy: Math.floor((correct / words.length) * 1000 + 0.5) / 1000,
    duration_sec: DURATION,
    long_pauses: [],
    difficult_words: difficult,
    band: cwpm >= 45 ? "green" : cwpm >= 25 ? "yellow" : "red",
    change_vs_last: 5,
    feedback_text_hi: feedbackHi({ name: DEMO_CHILD.name, result: { cwpm, correct, difficult_words: difficult }, changeVsLast: 5 }),
    feedback_source: "template",
  };
}

export function demoProgress(includeToday: boolean): Progress {
  const all = includeToday ? [...PREVIOUS, cwpm] : PREVIOUS;
  const attempts = all.map((c, i) => ({
    attempt_id: includeToday && i === all.length - 1 ? 999 : 900 + i,
    started_at: daysAgo(all.length - 1 - i + (includeToday ? 0 : 1)),
    cwpm: c,
    accuracy: 0.9,
    band: (c >= 45 ? "green" : c >= 25 ? "yellow" : "red") as Progress["attempts"][number]["band"],
  }));
  const best = Math.max(...all);
  const first = all[0];
  const last = all[all.length - 1];
  return {
    attempts,
    weekly_summary_hi: `इस हफ़्ते ${DEMO_CHILD.name} ने ${all.length} कहानियाँ पढ़ीं। सबसे अच्छा ${best} शब्द प्रति मिनट रहा। हफ़्ते की शुरुआत से ${last - first} शब्द ज़्यादा। बहुत अच्छा!`,
    streak_days: all.length,
    best_cwpm: best,
  };
}
