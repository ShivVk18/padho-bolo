// Offline engine (Web Speech + client scoring + template feedback), stored in IndexedDB with
// the fields POST /api/attempts/import needs. Scores come from lib/scoring.ts (deterministic).
import { levelChangeOf, replayLevels } from "@/lib/levels";
import { rememberLevel } from "@/lib/levelCache";
import type { AssessResult, Child, Grade, Passage, ReadingLanguage } from "@contracts/types";
import { getDb } from "@/lib/db";
import { feedbackEn, feedbackHi } from "@/lib/feedback";
import { aiFeedback } from "@/lib/ai/client";
import { streakDays } from "@/lib/streak";
import { score } from "@/lib/scoring";
import type { ListenResult } from "@/lib/webspeech";

/** Same key as A1's children cache (contracts/ownership.md "Offline fallback"). */
export const CHILDREN_CACHE_KEY = "padho-bolo:children-cache";

/** True if this child id came from the server (so the attempt can be synced later). */
export function isServerChild(childId: number): boolean {
  try {
    const raw = localStorage.getItem(CHILDREN_CACHE_KEY);
    const list = raw ? (JSON.parse(raw) as { id?: number }[]) : [];
    return Array.isArray(list) && list.some((c) => c?.id === childId);
  } catch {
    return false;
  }
}

export function newClientId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  } catch {
    /* insecure context */
  }
  return `cid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface LocalAssessInput {
  child: Child;
  passage: Passage;
  listen?: ListenResult;
  clientAttemptId?: string;
}

/** Scores locally, stores the attempt (pending sync for server children). attempt_id = Dexie id. */
export async function assessLocally({ child, passage, listen, clientAttemptId }: LocalAssessInput): Promise<AssessResult> {
  const language: ReadingLanguage = passage.language ?? (child.reading_language === "en" ? "en" : "hi");
  const words = listen?.words ?? [];
  const durationSec = listen?.durationSec ?? 0;
  const s = score(passage.text, words, { grade: child.grade, durationOverrideSec: durationSec, language });
  const db = getDb();
  const mine = await db.attempts.where("child_id").equals(child.id).sortBy("started_at");
  const prev = mine.filter((a) => (a.language ?? "hi") === language).pop();
  const changeVsLast = prev ? s.cwpm - prev.result.cwpm : null;
  const fb = { name: child.name, result: s, changeVsLast, readingLanguage: language };
  // Optional: Gemini phrases the Hindi message (validated on the server); else the template.
  const llmHi =
    s.correct > 0
      ? await aiFeedback({
          name: child.name,
          cwpm: s.cwpm,
          change_vs_last: changeVsLast,
          difficult_words: s.difficult_words,
          band: s.band,
          streak_days: streakDays([...mine.map((a) => a.started_at), new Date().toISOString()]),
          language,
        })
      : null;
  const cid = clientAttemptId ?? newClientId();
  const startedAt = new Date().toISOString();
  const result: Omit<AssessResult, "attempt_id"> = {
    ...s,
    language,
    transcript: words.map((w) => w.word).join(" "),
    change_vs_last: changeVsLast,
    feedback_text_hi: llmHi ?? feedbackHi(fb),
    feedback_text_en: feedbackEn(fb),
    feedback_source: llmHi ? "llm" : "template",
    child_id: child.id,
    passage_id: passage.id,
    started_at: startedAt,
    client_attempt_id: cid,
  };
  const id = await db.attempts.add({
    child_id: child.id,
    passage_id: passage.id,
    language,
    started_at: startedAt,
    result,
    client_attempt_id: cid,
    recognised: words,
    passage_text: passage.text,
    grade: child.grade as Grade,
    duration_sec: durationSec,
    pending_sync: isServerChild(child.id) ? 1 : 0,
    server_attempt_id: null,
  });
  // Levels on this device (lib/levels.ts): did this reading change the level?
  const history = [...mine.filter((a) => (a.language ?? "hi") === language).map((a) => a.result), s].map((r) => ({
    band: r.band,
    accuracy: r.accuracy,
  }));
  const levelChange = levelChangeOf(history, child.name);
  rememberLevel(child.id, language, replayLevels(history).level);
  if (levelChange) await db.attempts.update(id as number, { result: { ...result, level_change: levelChange } });
  return { ...result, level_change: levelChange, attempt_id: id as number };
}
