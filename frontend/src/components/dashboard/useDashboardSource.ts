// Where dashboard data comes from: the server (TanStack Query), the bundled demo, or nowhere (offline).
import type { AppState } from "@/state/context";

/** Fields A1 adds to useApp(); read defensively so this file works before and after they land. */
export type AppExtras = { connection?: string; selectChild?: (id: number) => void };

export type Source = "server" | "demo" | "offline";

export function dashboardSource(app: AppState): Source {
  if (app.demo || app.mode === "demo") return "demo";
  const h = app.health;
  if (h.kind === "ok" && h.health.db !== "error") return "server";
  if (h.kind === "unknown") return "server"; // first health check pending: try the server (query shows a skeleton)
  return "offline";
}
