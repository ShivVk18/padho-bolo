// Bridge to Agent 2's offline sync (`src/lib/sync.ts` exports `syncPending()`). Loaded lazily with
// import.meta.glob so the app still builds and runs before (or without) that module.
export type SyncFn = () => Promise<{ synced: number }>;

const modules = import.meta.glob<{ syncPending?: SyncFn }>("../lib/sync.ts");

export const runSyncPending: SyncFn = async () => {
  const load = Object.values(modules)[0];
  if (!load) return { synced: 0 };
  const mod = await load();
  return typeof mod.syncPending === "function" ? mod.syncPending() : { synced: 0 };
};
