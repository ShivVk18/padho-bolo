// Pure rules for the app shell (contracts/routes.md): which chrome a route shows and where
// "back" goes when there is no in-app history. Kept free of React so it is easy to test.
import type { MessageKey } from "@/i18n";

export interface ShellConfig {
  topBar: boolean;
  /** show the top-bar back button (otherwise the owl logo sits there) */
  back: boolean;
  bottomNav: boolean;
  /** wider content column (dashboards) */
  wide: boolean;
  /** title used when the page does not call useScreenMeta */
  defaultTitle: MessageKey | null;
}

const KNOWN = /^\/(welcome|setup|children|home|read\/[^/]+|checking\/[^/]+|result\/[^/]+|practice|dashboard|dashboard\/all|settings|about|progress|consent)?\/?$/;

/** Strip the router basename and any trailing slash. */
export function normalisePath(pathname: string, basename = "/"): string {
  let p = pathname;
  const base = basename.replace(/\/$/, "");
  if (base && p.startsWith(base)) p = p.slice(base.length) || "/";
  if (p.length > 1) p = p.replace(/\/+$/, "");
  return p || "/";
}

export function isKnownPath(pathname: string): boolean {
  return KNOWN.test(normalisePath(pathname));
}

export function shellFor(pathname: string, opts: { hasChildren: boolean }): ShellConfig {
  const p = normalisePath(pathname);
  const base: ShellConfig = { topBar: true, back: true, bottomNav: true, wide: false, defaultTitle: null };
  if (p === "/" || p === "/about" || p === "/progress" || p === "/consent") {
    return { ...base, topBar: false, back: false, bottomNav: false };
  }
  if (p === "/home") return { ...base, topBar: false, back: false, defaultTitle: "nav_home" };
  if (p === "/welcome") return { ...base, back: false, bottomNav: false, defaultTitle: "nav_title_welcome" };
  if (p === "/setup") {
    return { ...base, back: opts.hasChildren, bottomNav: opts.hasChildren, defaultTitle: "nav_title_setup" };
  }
  if (p.startsWith("/read/")) return { ...base, bottomNav: false, defaultTitle: "nav_title_read" };
  if (p.startsWith("/checking/")) return { ...base, bottomNav: false, defaultTitle: "nav_title_checking" };
  if (p === "/children") return { ...base, defaultTitle: "nav_title_children" };
  if (p.startsWith("/result/")) return { ...base, defaultTitle: "nav_title_result" };
  if (p === "/practice") return { ...base, defaultTitle: "nav_title_practice" };
  if (p === "/dashboard/all") return { ...base, wide: true, defaultTitle: "nav_title_dashboard_all" };
  if (p === "/dashboard") return { ...base, wide: true, defaultTitle: "nav_title_dashboard" };
  if (p === "/settings") return { ...base, defaultTitle: "nav_title_settings" };
  // 404: top bar (back → home), no bottom nav.
  return { ...base, bottomNav: false, defaultTitle: "nav_title_notfound" };
}

/** Logical parent for the top-bar back button when there is no in-app history. */
export function parentOf(pathname: string): string {
  const p = normalisePath(pathname);
  if (p === "/dashboard/all") return "/dashboard";
  if (p === "/setup") return "/children";
  return "/home";
}

/** The data router stores its history index in `history.state.idx`. */
export function hasInAppHistory(state: unknown = typeof window !== "undefined" ? window.history.state : null): boolean {
  const idx = (state as { idx?: unknown } | null)?.idx;
  return typeof idx === "number" && idx > 0;
}

export type BackTarget = { kind: "history" } | { kind: "parent"; to: string };

/** Where the top-bar back button goes: in-app history first, else the logical parent. */
export function backTarget(pathname: string, historyState?: unknown): BackTarget {
  return hasInAppHistory(historyState) ? { kind: "history" } : { kind: "parent", to: parentOf(pathname) };
}

/** Should the reading back-guard intercept this navigation? Moving on to the result is allowed. */
export function shouldGuardNavigation(currentPath: string, nextPath: string): boolean {
  if (normalisePath(currentPath) === normalisePath(nextPath)) return false;
  return !/\/(checking|result)\//.test(nextPath);
}
