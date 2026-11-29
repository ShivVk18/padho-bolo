// Seam (owned by Agent 1): TanStack Query keys shared by every screen. contracts/ownership.md.
import type { QueryClient } from "@tanstack/react-query";
import type { ReadingLanguage } from "@contracts/types";

export const qk = {
  health: ["health"] as const,
  children: ["children"] as const,
  child: (id: number) => ["child", id] as const,
  passage: (id: number | string) => ["passage", String(id)] as const,
  passageNext: (childId: number, lang: ReadingLanguage) => ["passage-next", childId, lang] as const,
  attempt: (attemptId: string) => ["attempt", attemptId] as const,
  progress: (childId: number, lang: ReadingLanguage) => ["progress", childId, lang] as const,
  practice: (childId: number, lang: ReadingLanguage) => ["practice", childId, lang] as const,
  level: (childId: number, lang: ReadingLanguage) => ["level", childId, lang] as const,
  dashboard: (childId: number, lang: ReadingLanguage) => ["dashboard", childId, lang] as const,
  overview: ["overview"] as const,
};

/** Call after any attempt or practice result is saved for `childId`. */
export function invalidateAfterAttempt(qc: QueryClient, childId: number): void {
  for (const root of ["progress", "practice", "level", "dashboard", "passage-next"]) {
    void qc.invalidateQueries({ queryKey: [root, childId] });
  }
  void qc.invalidateQueries({ queryKey: ["overview"] });
}
