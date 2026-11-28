// Browser-fallback storage (IndexedDB via Dexie). Holds children and attempts
// when the backend is unreachable — "इस फ़ोन पर सहेजा गया".
import Dexie, { type EntityTable } from "dexie";
import type { AssessResult, Child, Passage } from "@contracts/types";
import { LOCAL_PASSAGES } from "@/data/passages";

export interface LocalAttempt {
  id?: number;
  child_id: number;
  passage_id: number;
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
