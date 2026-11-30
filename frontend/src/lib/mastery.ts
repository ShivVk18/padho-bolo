// Practice mastery on this device (ported from the former backend, app/practice.py): a word is
// mastered after 3 correct practice tries in a row; a wrong try resets the streak. Mastered words
// leave the practice list. Stored per child + reading language in localStorage (guarded).
import type { ReadingLanguage } from "@contracts/types";
import { safeGet, safeSet } from "./prefs";
import { normaliseWord } from "./scoring";

export const MASTERY_STREAK = 3;

type Stats = Record<string, { streak: number; mastered: boolean }>;
const key = (childId: number, lang: ReadingLanguage) => `padho-bolo:practice:${childId}:${lang}`;

function load(childId: number, lang: ReadingLanguage): Stats {
  try {
    return (JSON.parse(safeGet(key(childId, lang)) ?? "{}") as Stats) ?? {};
  } catch {
    return {};
  }
}

/** Records one practice try; returns true when this try made the word mastered. */
export function recordPractice(childId: number, lang: ReadingLanguage, word: string, correct: boolean): boolean {
  const s = load(childId, lang);
  const k = normaliseWord(word);
  const prev = s[k] ?? { streak: 0, mastered: false };
  const streak = correct ? prev.streak + 1 : 0;
  const mastered = prev.mastered || streak >= MASTERY_STREAK;
  s[k] = { streak, mastered };
  safeSet(key(childId, lang), JSON.stringify(s));
  return mastered && !prev.mastered;
}

export function masteredWords(childId: number, lang: ReadingLanguage): string[] {
  return Object.entries(load(childId, lang))
    .filter(([, v]) => v.mastered)
    .map(([w]) => w);
}
