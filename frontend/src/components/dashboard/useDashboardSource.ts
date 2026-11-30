// Where dashboard data comes from: the bundled demo, this device (IndexedDB, lib/localDashboard.ts),
// or — only in the dormant server engine — a server.
import type { AppState } from "@/state/context";

export type Source = "server" | "demo" | "local";

export function dashboardSource(app: AppState): Source {
  if (app.demo || app.mode === "demo") return "demo";
  const h = app.health;
  if (h.kind === "ok" && h.health.db !== "error") return "server";
  return "local";
}
