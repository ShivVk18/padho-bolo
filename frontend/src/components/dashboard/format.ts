// Small pure helpers for the dashboard screens (Agent 4).
import type { DashboardData, Health, HealthStatus, OverviewChild, Trend } from "@contracts/types";
import type { OwlMood } from "@/components/decor";
import type { MessageKey } from "@/i18n";

export const HEALTH_COLOR: Record<HealthStatus, string> = {
  strong: "#22C55E",
  growing: "#F59E0B",
  needs_support: "#F4A7C0",
};

/** Softer background for chips/cards. */
export const HEALTH_BG: Record<HealthStatus, string> = {
  strong: "#DCFCE7",
  growing: "#FEF3C7",
  needs_support: "#FCE7F0",
};

export const HEALTH_ICON: Record<HealthStatus, string> = { strong: "🌟", growing: "🌱", needs_support: "🤝" };

export const HEALTH_OWL: Record<HealthStatus, OwlMood> = { strong: "happy", growing: "idle", needs_support: "thinking" };

export const HEALTH_LABEL: Record<HealthStatus, MessageKey> = {
  strong: "dash_status_strong",
  growing: "dash_status_growing",
  needs_support: "dash_status_needs_support",
};

export const TREND_ARROW: Record<Trend, string> = { up: "▲", down: "▼", steady: "▶", none: "•" };
export const TREND_COLOR: Record<Trend, string> = { up: "#15803D", down: "#B45309", steady: "#6B6880", none: "#9CA3AF" };
export const TREND_LABEL: Record<Trend, MessageKey> = {
  up: "dash_trend_up",
  down: "dash_trend_down",
  steady: "dash_trend_steady",
  none: "dash_trend_none",
};

export function locale(lang: "hi" | "en"): string {
  return lang === "hi" ? "hi-IN" : "en-IN";
}

/** "28 नव॰" style short date for an ISO timestamp or YYYY-MM-DD. */
export function shortDate(iso: string, lang: "hi" | "en"): string {
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(locale(lang), { day: "numeric", month: "short" }).format(d);
}

export function pct(x: number | null | undefined): number | null {
  return x === null || x === undefined ? null : Math.round(x * 100);
}

// ---- overview sort / filter (pure, tested) --------------------------------------------------------

export type OverviewSort = "name" | "health" | "wpm" | "recent";
export type OverviewFilter = "all" | HealthStatus | "new";

const HEALTH_RANK: Record<HealthStatus, number> = { needs_support: 0, growing: 1, strong: 2 };

/** Filters by health status ("new" = no attempts yet), then sorts. Health sorts children who need help first. */
export function sortFilterOverview(rows: OverviewChild[], sort: OverviewSort, filter: OverviewFilter): OverviewChild[] {
  const kept = rows.filter((r) =>
    filter === "all" ? true : filter === "new" ? r.health_status === null : r.health_status === filter,
  );
  const byName = (a: OverviewChild, b: OverviewChild) => a.name.localeCompare(b.name);
  const cmp: Record<OverviewSort, (a: OverviewChild, b: OverviewChild) => number> = {
    name: byName,
    health: (a, b) =>
      (a.health_status ? HEALTH_RANK[a.health_status] : 3) - (b.health_status ? HEALTH_RANK[b.health_status] : 3) ||
      (a.health_score ?? 101) - (b.health_score ?? 101) ||
      byName(a, b),
    wpm: (a, b) => (b.last_cwpm ?? -1) - (a.last_cwpm ?? -1) || byName(a, b),
    recent: (a, b) => (b.last_active ?? "").localeCompare(a.last_active ?? "") || byName(a, b),
  };
  return [...kept].sort(cmp[sort]);
}

export function formatUptime(sec: number): { key: MessageKey; n: number } {
  if (sec >= 3600) return { key: "dash_uptime_hr", n: Math.floor(sec / 3600) };
  return { key: "dash_uptime_min", n: Math.max(1, Math.floor(sec / 60)) };
}

/** The overall spoken server state for a health response (null = unreachable). */
export function overallKey(h: Health | null | undefined): MessageKey {
  if (!h) return "dash_srv_unreachable";
  return h.status === "ok" ? "dash_srv_all_ok" : "dash_srv_some_wait";
}

/** Keep only trend points inside the selected range (the server sends 30 days). */
export function withinRange(data: DashboardData, range: 7 | 30, now: number = Date.now()): DashboardData {
  if (range === 30) return data;
  const from = now - 7 * 864e5;
  const keep = (d: string) => new Date(d).getTime() >= from;
  return { ...data, cwpm_trend: data.cwpm_trend.filter((p) => keep(p.date)), accuracy_trend: data.accuracy_trend.filter((p) => keep(p.date)) };
}

