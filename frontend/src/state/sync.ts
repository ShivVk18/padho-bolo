// Bridge to the offline sync (`src/lib/sync.ts` exports `syncPending()`), loaded lazily so it stays
// out of the first bundle.
export type SyncFn = () => Promise<{ synced: number }>;

export const runSyncPending: SyncFn = async () => {
  const mod = await import("@/lib/sync");
  return typeof mod.syncPending === "function" ? mod.syncPending() : { synced: 0 };
};
