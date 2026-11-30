// Padho Bolo API contract v3 (live reading, learning loop, dashboard) — mirrors contracts/api.md. Owned by LEAD.
// Frontend imports this via the "@contracts/types" alias.

export type Grade = 1 | 2 | 3;
export type Band = "red" | "yellow" | "green";
export type WordStatus = "correct" | "wrong" | "skipped" | "check";
/** Language the CHILD is learning to read (not the parent's app language). */
export type ReadingLanguage = "hi" | "en";

export type Level = 1 | 2 | 3 | 4 | 5;
export type AsrStatus = "ready" | "loading" | "error";

export interface Health {
  /** "ok" when Whisper is ready and the DB answers; otherwise "degraded" (still 200). */
  status: "ok" | "degraded";
  whisper: AsrStatus;
  /** Live (fast) model used for highlighting while reading. "disabled" when LIVE_ENABLED=false. */
  live: AsrStatus | "disabled";
  llm: "available" | "unavailable";
  db: "ok" | "error";
  whisper_model: string;
  live_model: string;
  /** true when ASR_MOCK=1 (CI / E2E): transcripts are scripted, not real. */
  asr_mock: boolean;
  /** v4: the server's voice for spoken messages ("none" → the browser's own voice) */
  tts?: "sarvam" | "piper" | "none";
  version: string;
  uptime_sec: number;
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
  source: "seed" | "generated" | "imported";
  /** Difficulty level 1..5 within the grade (v3). */
  level: Level;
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

export interface LevelChange {
  from: Level;
  to: Level;
  direction: "up" | "down";
  /** up: "बधाई हो! {name} अब लेवल {n} पर है!" ; down: never negative ("आज आसान कहानी पढ़ेंगे") */
  message_hi: string;
  message_en: string;
}

export interface AssessResult extends ScoreResult {
  attempt_id: number;
  language: ReadingLanguage;
  transcript: string;
  change_vs_last: number | null;
  feedback_text_hi: string;
  feedback_text_en: string;
  feedback_source: "llm" | "template";
  // v3 — always sent by the server; the browser-only engines may omit them.
  child_id?: number;
  passage_id?: number;
  started_at?: string;
  /** Level the child was at when reading this passage. */
  level?: Level;
  /** Non-null only on the attempt that changed the level. */
  level_change?: LevelChange | null;
  client_attempt_id?: string | null;
  source?: "upload" | "live" | "imported";
}

/** GET /api/attempts/{id} — everything the result screen needs after a refresh. */
export interface AttemptDetail extends AssessResult {
  child_id: number;
  passage_id: number;
  started_at: string;
  passage_text: string;
  grade: Grade;
}

/** POST /api/attempts/import — sync of an attempt made offline (Web Speech + client scoring). */
export interface AttemptImport {
  client_attempt_id: string;
  child_id: number;
  passage_id?: number | null;
  passage_text: string;
  language: ReadingLanguage;
  grade: Grade;
  recognised: RecognisedWord[];
  duration_sec: number;
  started_at: string;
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

// ---- learning loop (v3) --------------------------------------------------

export type PracticeReason = "wrong" | "check" | "skipped" | "pause";

export interface PracticeWord {
  word: string;
  reason: PracticeReason;
  /** how often it caused trouble in the last 14 days */
  times: number;
}

export interface PracticeList {
  language: ReadingLanguage;
  words: PracticeWord[]; // max 5
}

export interface PracticeResult {
  word: string;
  heard: string;
  correct: boolean;
  feedback_text_hi: string;
  feedback_text_en: string;
  attempts: number;
  correct_streak: number;
  /** true once 3 correct practice attempts in a row */
  mastered: boolean;
}

export interface LevelInfo {
  language: ReadingLanguage;
  grade: Grade;
  level: Level;
  max_level: 5;
  /** 0..1 — share of the qualifying streak needed for the next level */
  progress_to_next: number;
  rule_hi: string;
  rule_en: string;
}

// ---- dashboard (v3) --------------------------------------------------------

export type HealthStatus = "strong" | "growing" | "needs_support";
export type Trend = "up" | "down" | "steady" | "none";

export interface DashboardData {
  language: ReadingLanguage;
  child: { id: number; name: string; grade: Grade; avatar: string; level: Level; progress_to_next: number };
  reading_health: { status: HealthStatus; score: number; summary_hi: string; summary_en: string };
  kpis: {
    latest_cwpm: number | null;
    avg_cwpm_7d: number | null;
    change_vs_prev_7d: number | null;
    accuracy_7d: number | null; // 0..1
    streak_days: number;
    total_attempts: number;
    minutes_read_7d: number; // 1 dp
    words_mastered: number;
  };
  cwpm_trend: { date: string; cwpm: number; band: Band }[]; // last 30 days, one point per attempt, oldest → newest
  accuracy_trend: { date: string; accuracy: number }[];
  benchmark: { grade_target_low: number; grade_target_high: number; label_hi: string; label_en: string };
  difficult_words: { word: string; times: number; mastered: boolean }[];
  error_mix: { wrong: number; skipped: number; check: number; long_pauses: number }; // last 7 days
  activity_calendar: { date: string; attempts: number }[]; // 35 days (5 weeks), oldest → newest, YYYY-MM-DD
  recent_attempts: { attempt_id: number; date: string; passage_preview: string; cwpm: number; accuracy: number; band: Band }[];
  next_steps_hi: [string, string];
  next_steps_en: [string, string];
}

export interface OverviewChild {
  id: number;
  name: string;
  grade: Grade;
  avatar: string;
  reading_language: ReadingLanguage;
  level: Level;
  last_cwpm: number | null;
  trend: Trend;
  health_status: HealthStatus | null; // null = no attempts yet
  health_score: number | null;
  total_attempts: number;
  last_active: string | null; // ISO-8601 UTC
}

export interface Overview {
  children: OverviewChild[];
}

// ---- real-time reading WebSocket (contracts/ws-protocol.md) -----------------

export type LiveWordStatus = "correct" | "wrong" | "pending";

export type WsClientMessage =
  | { type: "start"; child_id: number; passage_id: number; sample_rate: 16000; session_id?: string; client_attempt_id?: string; token?: string }
  | { type: "stop" }
  | { type: "cancel" };

export type WsServerMessage =
  | { type: "ready"; session_id: string; max_audio_sec: number; live: boolean }
  | { type: "partial"; words: { index: number; status: LiveWordStatus }[]; current_index: number; elapsed_sec: number }
  | { type: "stopping"; reason: "user" | "silence" | "max_duration" }
  | { type: "final"; result: AssessResult }
  | { type: "error"; code: WsErrorCode; message_hi: string; message_en: string };

export type WsErrorCode =
  | "BUSY"
  | "auth_required"
  | "child_not_found"
  | "passage_not_found"
  | "bad_message"
  | "asr_loading"
  | "asr_error"
  | "idle_timeout"
  | "internal_error";

export interface ApiError {
  error: { code: string; message_hi: string; message_en: string };
}

export interface RecognisedWord {
  word: string;
  start: number;
  end: number;
  prob: number | null;
}

// ---- parent accounts (v4) ----------------------------------------------------

export interface User {
  id: number;
  name: string;
  /** lowercased email or phone number */
  login: string;
  created_at: string;
}

export interface AuthResponse {
  token: string;
  user: User;
  /** register only: children from before accounts existed that this (first) parent received */
  claimed_children?: number;
}
