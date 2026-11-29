// Where dashboard data comes from: the server (TanStack Query), the bundled demo, or nowhere (offline).
import type { AppState } from "@/state/context";

export type Source = "server" | "demo" | "offline";

export function dashboardSource(app: AppState): Source {
  if (app.demo || app.mode === "demo") return "demo";
  const h = app.health;
  if (h.kind === "ok" && h.health.db !== "error") return "server";
  if (h.kind === "unknown") return "server"; // first health check pending: the query waits (skeleton)
  return "offline";
}
