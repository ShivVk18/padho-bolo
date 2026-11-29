// Pure mode-selection logic: which engine checks the child's reading.
import type { HealthState } from "./api";

/**
 * server  – record audio / stream to the backend (Whisper on the backend)
 * browser – Web Speech API + client-side scoring + template feedback, stored in IndexedDB.
 *           Used when the backend is unreachable AND while Whisper is still loading
 *           (v3: the app never blocks on a "waiting" screen).
 * demo    – bundled sample data, no backend, no mic
 * checking – first health check has not finished yet
 * waiting – legacy (v2); no longer produced by `decideMode`.
 */
export type AppMode = "server" | "browser" | "demo" | "waiting" | "checking";

/** What the top-bar pill shows (contracts/ownership.md `connection`). */
export type Connection = "online" | "starting" | "offline" | "demo";

export interface ModeInput {
  demo: boolean;
  health: HealthState;
  /** user explicitly chose "check on the phone" */
  preferBrowser: boolean;
}

export function decideMode({ demo, health, preferBrowser }: ModeInput): AppMode {
  if (demo) return "demo";
  if (health.kind === "unknown") return "checking";
  if (health.kind === "unreachable") return "browser";
  if (health.health.whisper === "ready" && health.health.db !== "error" && !preferBrowser) return "server";
  return "browser";
}

/** Connection status for the top-bar pill. "unknown" (first check pending) counts as offline. */
export function connectionOf(demo: boolean, health: HealthState): Connection {
  if (demo) return "demo";
  if (health.kind !== "ok") return "offline";
  if (health.health.db === "error") return "offline";
  if (health.health.whisper === "ready") return "online";
  if (health.health.whisper === "loading") return "starting";
  return "offline";
}

/** The server answers (even if Whisper is still loading): data endpoints and offline sync work. */
export function serverReachable(health: HealthState): boolean {
  return health.kind === "ok" && health.health.db !== "error";
}

/** Detect demo mode from the URL (`?demo=1`). */
export function isDemoUrl(search: string): boolean {
  const v = new URLSearchParams(search).get("demo");
  return v !== null && v !== "0" && v !== "false";
}

/** Where data is stored for a given mode (for picking the selected child pref). */
export function storageScope(mode: AppMode): "server" | "local" | "demo" {
  if (mode === "demo") return "demo";
  if (mode === "server") return "server";
  return "local";
}
