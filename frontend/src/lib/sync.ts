// Offline → server sync (contracts/ownership.md). A1 calls `syncPending()` on app start when online
// and on every offline → online transition. Idempotent twice over: one run at a time here, and the
// server dedupes on client_attempt_id (POST /api/attempts/import).
import { api, ApiClientError } from "./api";
import { getDb } from "./db";

let inflight: Promise<{ synced: number }> | null = null;

export function syncPending(): Promise<{ synced: number }> {
  if (!inflight) inflight = run().finally(() => (inflight = null));
  return inflight;
}

async function run(): Promise<{ synced: number }> {
  const db = getDb();
  const rows = await db.attempts.where("pending_sync").equals(1).sortBy("started_at");
  let synced = 0;
  for (const row of rows) {
    if (row.id === undefined || !row.client_attempt_id || !row.passage_text) {
      if (row.id !== undefined) await db.attempts.update(row.id, { pending_sync: 0, sync_error: "incomplete" });
      continue;
    }
    try {
      const r = await api.importAttempt({
        client_attempt_id: row.client_attempt_id,
        child_id: row.child_id,
        passage_id: row.passage_id,
        passage_text: row.passage_text,
        language: row.language ?? "hi",
        grade: row.grade ?? 2,
        recognised: row.recognised ?? [],
        duration_sec: row.duration_sec ?? row.result.duration_sec ?? 0,
        started_at: row.started_at,
      });
      await db.attempts.update(row.id, { pending_sync: 0, server_attempt_id: r.attempt_id, sync_error: undefined });
      synced++;
    } catch (e) {
      if (!(e instanceof ApiClientError) || e.isNetwork || e.status >= 500) break; // offline again: retry later
      // 4xx (e.g. the child was deleted on the server): never retry this row.
      await db.attempts.update(row.id, { pending_sync: 0, sync_error: e.code });
    }
  }
  return { synced };
}

/** Server attempt id for a synced local route id ("local-7"), else null. */
export async function syncedServerId(routeId: string): Promise<number | null> {
  const n = Number(String(routeId).replace(/^local-/, ""));
  if (!Number.isFinite(n)) return null;
  const row = await getDb().attempts.get(n);
  return row?.server_attempt_id ?? null;
}
