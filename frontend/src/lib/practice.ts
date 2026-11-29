// Practice + level helpers (Agent 3). Pure logic, unit-tested in practice.test.ts.
// Mirrors the server rules in backend/app/practice.py (contracts/api.md "Learning-loop rules").
import type { LongPause, PracticeReason, PracticeWord, WordResult } from "@contracts/types";
import { normaliseWord, phoneticKey, tokenise } from "./scoring";

export const MAX_TRIES = 3;
export const MAX_PRACTICE_WORDS = 5;
export const PRACTICE_WINDOW_DAYS = 14;
const FUZZY_MIN_CHARS = 5;

// ---- word comparison (same rule as the server) -------------------------------------------

/** Levenshtein distance in code points. */
export function charDistance(a: string, b: string): number {
  const A = [...a];
  const B = [...b];
  let prev = Array.from({ length: B.length + 1 }, (_, j) => j);
  for (let i = 1; i <= A.length; i++) {
    const cur = [i];
    for (let j = 1; j <= B.length; j++) {
      cur[j] = Math.min(prev[j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1), prev[j] + 1, cur[j - 1] + 1);
    }
    prev = cur;
  }
  return prev[B.length];
}

/** True if `heard` matches `target`: exact after normalisation, or ≤ 1 edit for targets of ≥ 5 chars. */
export function isMatch(target: string, heard: string): boolean {
  const t = normaliseWord(target);
  const h = normaliseWord(heard);
  if (!t || !h) return false;
  if (t === h || phoneticKey(target) === phoneticKey(heard)) return true; // sound-alike (spec §1b)
  return [...t].length >= FUZZY_MIN_CHARS && charDistance(t, h) <= 1;
}

/** Any recognised token of `transcript` matches the target word. */
export function transcriptMatches(target: string, transcript: string): boolean {
  return tokenise(transcript).some((tok) => isMatch(target, tok));
}

// ---- practice words from local (offline) attempts ------------------------------------------

export interface AttemptLike {
  started_at: string;
  word_results: WordResult[];
  long_pauses?: LongPause[];
}

const REASONS: PracticeReason[] = ["wrong", "skipped", "check", "pause"]; // tie priority

/** Same selection as GET /children/{id}/practice, computed from attempts stored on the phone. */
export function practiceWordsFrom(
  attempts: AttemptLike[],
  now: Date = new Date(),
  mastered: Iterable<string> = [],
): PracticeWord[] {
  const start = now.getTime() - PRACTICE_WINDOW_DAYS * 864e5;
  const skip = new Set([...mastered].map(normaliseWord));
  const counts = new Map<string, Record<PracticeReason, number>>();
  const last = new Map<string, number>();
  const rows = attempts
    .map((a, i) => ({ a, t: new Date(a.started_at).getTime(), i }))
    .filter(({ t }) => t > start && t <= now.getTime())
    .sort((x, y) => x.t - y.t || x.i - y.i);
  rows.forEach(({ a }, order) => {
    const add = (word: string, reason: PracticeReason) => {
      if (!word) return;
      const c = counts.get(word) ?? { wrong: 0, skipped: 0, check: 0, pause: 0 };
      c[reason]++;
      counts.set(word, c);
      last.set(word, order);
    };
    for (const wr of a.word_results ?? []) {
      if (wr.status === "wrong" || wr.status === "check" || wr.status === "skipped") add(wr.word, wr.status);
    }
    for (const lp of a.long_pauses ?? []) add(lp.before_word, "pause");
  });
  const out: (PracticeWord & { last: number })[] = [];
  for (const [word, c] of counts) {
    if (skip.has(normaliseWord(word))) continue;
    const reason = REASONS.reduce((best, r) => (c[r] > c[best] ? r : best), REASONS[0]);
    out.push({ word, reason, times: REASONS.reduce((s, r) => s + c[r], 0), last: last.get(word) ?? 0 });
  }
  out.sort((x, y) => y.times - x.times || y.last - x.last || x.word.localeCompare(y.word));
  return out.slice(0, MAX_PRACTICE_WORDS).map(({ word, reason, times }) => ({ word, reason, times }));
}

// ---- practice flow (reducer) ------------------------------------------------------------------

export type WordOutcome = "correct" | "missed";
export type PracticePhase =
  | "listen" // the app is saying "सुनो: {word}"
  | "ready" // waiting for the child to press the mic
  | "recording"
  | "checking"
  | "correct"
  | "retry" // wrong, tries left
  | "moveOn" // 3 tries used, encourage and move on
  | "done";

export interface PracticeState {
  words: string[];
  index: number;
  tries: number;
  outcomes: (WordOutcome | null)[];
  phase: PracticePhase;
  heard: string;
  /** a transient problem (mic denied, network) — does NOT use up a try */
  error: string | null;
}

export type PracticeAction =
  | { type: "listened" }
  | { type: "replay" }
  | { type: "record" }
  | { type: "check" }
  | { type: "result"; correct: boolean; heard?: string }
  | { type: "error"; error: string }
  | { type: "next" }
  /** no way to listen on this device: move on without a verdict */
  | { type: "skip" };

export function initPractice(words: string[]): PracticeState {
  return {
    words,
    index: 0,
    tries: 0,
    outcomes: words.map(() => null),
    phase: words.length ? "listen" : "done",
    heard: "",
    error: null,
  };
}

export function practiceReducer(s: PracticeState, a: PracticeAction): PracticeState {
  switch (a.type) {
    case "listened":
      return s.phase === "listen" ? { ...s, phase: "ready" } : s;
    case "replay":
      return s.phase === "done" || s.phase === "recording" || s.phase === "checking" ? s : { ...s, phase: "listen" };
    case "record":
      return s.phase === "ready" || s.phase === "retry" || s.phase === "listen"
        ? { ...s, phase: "recording", error: null }
        : s;
    case "check":
      return s.phase === "recording" ? { ...s, phase: "checking" } : s;
    case "error":
      return s.phase === "recording" || s.phase === "checking" ? { ...s, phase: "ready", error: a.error } : s;
    case "result": {
      if (s.phase !== "checking" && s.phase !== "recording") return s;
      const tries = s.tries + 1;
      const heard = a.heard ?? "";
      if (a.correct) {
        const outcomes = [...s.outcomes];
        outcomes[s.index] = "correct";
        return { ...s, tries, heard, outcomes, phase: "correct", error: null };
      }
      if (tries >= MAX_TRIES) {
        const outcomes = [...s.outcomes];
        outcomes[s.index] = "missed";
        return { ...s, tries, heard, outcomes, phase: "moveOn", error: null };
      }
      return { ...s, tries, heard, phase: "retry", error: null };
    }
    case "skip": {
      if (s.phase === "done") return s;
      const outcomes = [...s.outcomes];
      outcomes[s.index] = outcomes[s.index] ?? "missed";
      const index = s.index + 1;
      if (index >= s.words.length) return { ...s, outcomes, phase: "done" };
      return { ...s, outcomes, index, tries: 0, heard: "", phase: "listen", error: null };
    }
    case "next": {
      if (s.phase !== "correct" && s.phase !== "moveOn") return s;
      const index = s.index + 1;
      if (index >= s.words.length) return { ...s, phase: "done" };
      return { ...s, index, tries: 0, heard: "", phase: "listen", error: null };
    }
  }
}

/** One star per word said correctly (within 3 tries). */
export function starsEarned(s: Pick<PracticeState, "outcomes">): number {
  return s.outcomes.filter((o) => o === "correct").length;
}

// ---- per-device memory (localStorage, always guarded) ---------------------------------------

const SEEN_KEY = "padho-bolo:levelup-seen";
const LEVEL_KEY = "padho-bolo:learn-level";
const MAX_SEEN = 50;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode / storage full: celebration may show again, which is harmless */
  }
}

export function levelUpSeen(attemptId: string): boolean {
  const ids = readJson<unknown>(SEEN_KEY, []);
  return Array.isArray(ids) && ids.includes(String(attemptId));
}

export function markLevelUpSeen(attemptId: string): void {
  const raw = readJson<unknown>(SEEN_KEY, []);
  const ids = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
  if (ids.includes(String(attemptId))) return;
  writeJson(SEEN_KEY, [...ids, String(attemptId)].slice(-MAX_SEEN));
}

interface LevelMemory {
  level: number;
  /** epoch ms of the last time the level went down */
  downAt?: number;
}

const EASIER_FOR_MS = 24 * 3600e3;

function levelMemory(): Record<string, LevelMemory> {
  const all = readJson<Record<string, LevelMemory> | null>(LEVEL_KEY, {});
  return all && typeof all === "object" ? all : {};
}

function nextMemory(prev: LevelMemory | undefined, level: number, now: number): LevelMemory {
  let downAt = prev?.downAt;
  if (prev && level < prev.level) downAt = now;
  if (prev && level > prev.level) downAt = undefined;
  return { level, downAt };
}

/** Read-only: did the level go down within the last day (counting `level` as the newest value)? */
export function easierToday(childId: number, lang: string, level: number, now: number = Date.now()): boolean {
  const m = nextMemory(levelMemory()[`${childId}:${lang}`], level, now);
  return m.downAt !== undefined && now - m.downAt < EASIER_FOR_MS;
}

/**
 * Remembers the last level seen for (child, language) and reports whether the level went down
 * within the last day — Home then says "आज आसान कहानी पढ़ेंगे" (never anything negative).
 */
export function noteLevel(childId: number, lang: string, level: number, now: number = Date.now()): { easier: boolean } {
  const all = levelMemory();
  const key = `${childId}:${lang}`;
  const prev = all[key];
  const m = nextMemory(prev, level, now);
  if (!prev || prev.level !== m.level || prev.downAt !== m.downAt) writeJson(LEVEL_KEY, { ...all, [key]: m });
  return { easier: m.downAt !== undefined && now - m.downAt < EASIER_FOR_MS };
}
