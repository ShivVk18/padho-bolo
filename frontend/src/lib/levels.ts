// Reading levels 1..5 per child and reading language, on this device (ported from the former
// FastAPI backend, app/levels.py). Deterministic replay over the stored attempts, oldest first:
// - Up: the last 3 attempts AT the current level are all green with accuracy ≥ 0.90 → level + 1 (max 5).
// - Down (gentle): the last 3 attempts at the current level are all red → level − 1 (min 1).
// Only attempts at the current level count, so the streak restarts after every change.
import type { Band, LevelChange, LevelInfo, ReadingLanguage } from "@contracts/types";

export const MAX_LEVEL = 5;
export const MIN_LEVEL = 1;
export const STREAK_NEEDED = 3;
const UP_MIN_ACCURACY = 0.9;

export const RULE_HI = "लगातार 3 कहानियाँ हरे रंग में और 90% सही पढ़ने पर अगला लेवल।";
export const RULE_EN = "Read 3 stories in a row in the green band with 90% accuracy to reach the next level.";

export interface LevelAttempt {
  band: Band;
  accuracy: number;
}

interface Replay {
  level: number;
  /** level each attempt was read at */
  at: number[];
  /** change caused by the newest attempt, if any */
  lastChange: { from: number; to: number; direction: "up" | "down" } | null;
}

const qualifies = (a: LevelAttempt) => a.band === "green" && (a.accuracy ?? 0) >= UP_MIN_ACCURACY;

/** Replays attempts (oldest first). */
export function replayLevels(attempts: LevelAttempt[]): Replay {
  let level = MIN_LEVEL;
  const at: number[] = [];
  let lastChange: Replay["lastChange"] = null;
  attempts.forEach((a, i) => {
    at.push(level);
    lastChange = null;
    const window = attempts.slice(Math.max(0, i - STREAK_NEEDED + 1), i + 1);
    const levels = at.slice(Math.max(0, i - STREAK_NEEDED + 1), i + 1);
    if (window.length < STREAK_NEEDED || levels.some((l) => l !== level)) return;
    if (window.every(qualifies) && level < MAX_LEVEL) {
      lastChange = { from: level, to: level + 1, direction: "up" };
      level += 1;
    } else if (window.every((w) => w.band === "red") && level > MIN_LEVEL) {
      lastChange = { from: level, to: level - 1, direction: "down" };
      level -= 1;
    }
  });
  return { level, at, lastChange };
}

export function levelInfo(attempts: LevelAttempt[], grade: number, language: ReadingLanguage): LevelInfo {
  const { level, at } = replayLevels(attempts);
  let streak = 0;
  for (let i = attempts.length - 1; i >= 0 && streak < STREAK_NEEDED; i--) {
    if (at[i] !== level || !qualifies(attempts[i])) break;
    streak++;
  }
  return {
    language,
    grade: grade as LevelInfo["grade"],
    level: level as LevelInfo["level"],
    max_level: MAX_LEVEL as LevelInfo["max_level"],
    progress_to_next: level >= MAX_LEVEL ? 1 : Math.round((streak / STREAK_NEEDED) * 1000) / 1000,
    rule_hi: RULE_HI,
    rule_en: RULE_EN,
  };
}

/** The level change caused by the newest attempt (for the result screen's celebration). */
export function levelChangeOf(attempts: LevelAttempt[], name: string): LevelChange | null {
  const c = replayLevels(attempts).lastChange as Replay["lastChange"];
  if (!c) return null;
  const base = { from: c.from as LevelChange["from"], to: c.to as LevelChange["to"], direction: c.direction };
  return c.direction === "up"
    ? { ...base, message_hi: `बधाई हो! ${name} अब लेवल ${c.to} पर है!`, message_en: `Congratulations! ${name} is now on level ${c.to}!` }
    : { ...base, message_hi: "आज आसान कहानी पढ़ेंगे।", message_en: "Today we will read an easier story." };
}
