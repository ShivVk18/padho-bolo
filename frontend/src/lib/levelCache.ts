// Last level the server reported per child + reading language, so offline stories match it.
// Per-device convenience only (localStorage, guarded); the server stays the source of truth.
import type { ReadingLanguage } from "@contracts/types";
import { safeGet, safeSet } from "./prefs";

const key = (childId: number, lang: ReadingLanguage) => `padho-bolo:level:${childId}:${lang}`;

export function rememberLevel(childId: number, lang: ReadingLanguage, level: number): void {
  safeSet(key(childId, lang), String(level));
}

export function cachedLevel(childId: number, lang: ReadingLanguage): number | undefined {
  const n = Number(safeGet(key(childId, lang)));
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : undefined;
}
