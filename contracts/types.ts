// Padho Bolo API contract v2 (Hindi + English) — mirrors contracts/api.md. Owned by LEAD.
// Frontend imports this via the "@contracts/types" alias.

export type Grade = 1 | 2 | 3;
export type Band = "red" | "yellow" | "green";
export type WordStatus = "correct" | "wrong" | "skipped" | "check";
/** Language the CHILD is learning to read (not the parent's app language). */
export type ReadingLanguage = "hi" | "en";

export interface Health {
  whisper: "ready" | "loading" | "error";
  llm: "available" | "unavailable";
  version: string;
}

export interface ChildCreate {
  name: string;
  grade: Grade;
  avatar: string;
  reading_language?: ReadingLanguage;
}

export interface Child {
  id: number;
  name: string;
  grade: Grade;
  avatar: string;
  reading_language: ReadingLanguage;
  created_at: string;
}

export type ChildUpdate = Partial<Pick<Child, "name" | "grade" | "avatar" | "reading_language">>;

export interface Passage {
  id: number;
  grade: Grade;
  language: ReadingLanguage;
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
  language: ReadingLanguage;
  transcript: string;
  change_vs_last: number | null;
  feedback_text_hi: string;
  feedback_text_en: string;
  feedback_source: "llm" | "template";
}

export interface AttemptSummary {
  attempt_id: number;
  started_at: string;
  language: ReadingLanguage;
  cwpm: number;
  accuracy: number;
  band: Band;
}

export interface Progress {
  language: ReadingLanguage;
  attempts: AttemptSummary[];
  weekly_summary_hi: string;
  weekly_summary_en: string;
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
