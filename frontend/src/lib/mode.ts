// Pure mode-selection logic: which engine checks the child's reading.
import type { HealthState } from "./api";

/**
 * server  – record audio, POST /api/assess (Whisper on the backend)
 * browser – Web Speech API + client-side scoring + template feedback, stored in IndexedDB
 * demo    – bundled sample data, no backend, no mic
 * waiting – backend is up but Whisper is still loading; UI shows a friendly wait
 *           screen and offers the browser fallback
 * checking – first health check has not finished yet
 */
export type AppMode = "server" | "browser" | "demo" | "waiting" | "checking";

export interface ModeInput {
  demo: boolean;
  health: HealthState;
  /** user chose "check on the phone" while Whisper was loading */
  preferBrowser: boolean;
}

export function decideMode({ demo, health, preferBrowser }: ModeInput): AppMode {
  if (demo) return "demo";
  if (health.kind === "unknown") return "checking";
  if (health.kind === "unreachable") return "browser";
  switch (health.health.whisper) {
    case "ready":
      return "server";
    case "loading":
      return preferBrowser ? "browser" : "waiting";
    default:
      return "browser";
  }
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
