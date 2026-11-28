// Padho Bolo API contract v1 — mirrors contracts/api.md. Owned by LEAD.
// Frontend imports this via the "@contracts/types" alias.

export type Grade = 1 | 2 | 3;
export type Band = "red" | "yellow" | "green";
export type WordStatus = "correct" | "wrong" | "skipped" | "check";

export interface Health {
  whisper: "ready" | "loading" | "error";
  llm: "available" | "unavailable";
  version: string;
}

export interface ChildCreate {
  name: string;
  grade: Grade;
  avatar: string;
}

export interface Child extends ChildCreate {
  id: number;
  created_at: string;
}

export interface Passage {
  id: number;
  grade: Grade;
  text: string;
  source: "seed" | "generated";
}

export interface WordResult {
  word: string;
  status: WordStatus;
  heard?: string;
}

export interface LongPause {
  before_word: string;
  gap_sec: number;
}

/** Output of the deterministic scorer (identical in Python and TypeScript). */
export interface ScoreResult {
  word_results: WordResult[];
  insertions: number;
  correct: number;
  total: number;
  cwpm: number;
  accuracy: number;
  duration_sec: number;
  long_pauses: LongPause[];
  difficult_words: string[];
  band: Band;
}

export interface AssessResult extends ScoreResult {
  attempt_id: number;
  transcript: string;
  change_vs_last: number | null;
  feedback_text_hi: string;
  feedback_source: "llm" | "template";
}

export interface AttemptSummary {
  attempt_id: number;
  started_at: string;
  cwpm: number;
  accuracy: number;
  band: Band;
}

export interface Progress {
  attempts: AttemptSummary[];
  weekly_summary_hi: string;
  streak_days: number;
  best_cwpm: number;
}

export interface ApiError {
  error: { code: string; message_hi: string; message_en: string };
}

export interface RecognisedWord {
  word: string;
  start: number;
  end: number;
  prob: number | null;
}
