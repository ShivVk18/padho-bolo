// Browser-fallback storage (IndexedDB via Dexie). Holds children and attempts
// when the backend is unreachable — "इस फ़ोन पर सहेजा गया".
import Dexie, { type EntityTable } from "dexie";
import type { AssessResult, Child, Passage, ReadingLanguage } from "@contracts/types";
import { LOCAL_PASSAGES } from "@/data/passages";

export interface LocalAttempt {
  id?: number;
  child_id: number;
  passage_id: number;
  /** v2: reading language of the attempt (v1 rows are migrated to "hi"). */
  language: ReadingLanguage;
  started_at: string;
  result: Omit<AssessResult, "attempt_id">;
}

export class PadhoDB extends Dexie {
  children!: EntityTable<Child, "id">;
  passages!: EntityTable<Passage, "id">;
  attempts!: EntityTable<LocalAttempt, "id">;

  constructor(name = "padho-bolo") {
    super(name);
    this.version(1).stores({
      children: "++id",
      passages: "id, grade",
      attempts: "++id, child_id, started_at",
    });
    // v2 (Hindi + English): children get reading_language, attempts get language,
    // passages are indexed by language and refreshed with the English set.
    this.version(2)
      .stores({
        children: "++id",
        passages: "id, grade, language",
        attempts: "++id, child_id, started_at, language",
      })
      .upgrade(async (tx) => {
        await tx
          .table("children")
          .toCollection()
          .modify((c: Partial<Child>) => {
            if (c.reading_language !== "en") c.reading_language = "hi";
          });
        await tx
          .table("attempts")
          .toCollection()
          .modify((a: Partial<LocalAttempt>) => {
            if (a.language !== "en") a.language = "hi";
          });
        await tx.table("passages").bulkPut(LOCAL_PASSAGES);
      });
    this.on("populate", (tx) => {
      void tx.table("passages").bulkAdd(LOCAL_PASSAGES);
    });
  }
}

let instance: PadhoDB | null = null;
export function getDb(): PadhoDB {
  if (!instance) instance = new PadhoDB();
  return instance;
}

export async function clearLocalData(): Promise<void> {
  const db = getDb();
  await db.transaction("rw", db.children, db.attempts, async () => {
    await db.children.clear();
    await db.attempts.clear();
  });
}
