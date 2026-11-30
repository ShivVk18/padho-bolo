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
  /** tablet / desktop: show the icon rail or sidebar (false on first-run / consent screens) */
  nav: boolean;
  /** reading focus mode: the desktop sidebar collapses to the icon rail */
  focus: boolean;
  /** breadcrumb trail before the page title (desktop top bar) */
  crumbs: { key: MessageKey; to: string }[];
}

const HOME_CRUMB = { key: "nav_home" as MessageKey, to: "/home" };

const KNOWN = /^\/(welcome|setup|children|home|read\/[^/]+|checking\/[^/]+|result\/[^/]+|practice|dashboard|dashboard\/all|settings|about|start|progress|consent|login|register|onboarding)?\/?$/;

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
  const base: ShellConfig = {
    topBar: true,
    back: true,
    bottomNav: true,
    wide: false,
    defaultTitle: null,
    nav: true,
    focus: false,
    crumbs: [HOME_CRUMB],
  };
  if (p === "/" || p === "/start" || p === "/about" || p === "/progress" || p === "/consent") {
    return { ...base, topBar: false, back: false, bottomNav: false, nav: false, crumbs: [] };
  }
  // Phone: no top bar on home (the page has its own header). Tablet/desktop always show the top bar.
  if (p === "/home") return { ...base, topBar: false, back: false, defaultTitle: "nav_home", crumbs: [] };
  if (p === "/login" || p === "/register") {
    return { ...base, back: false, bottomNav: false, nav: false, defaultTitle: null, crumbs: [] };
  }
  if (p === "/onboarding") return { ...base, back: false, bottomNav: false, nav: false, defaultTitle: null, crumbs: [] };
  if (p === "/welcome") {
    return { ...base, back: false, bottomNav: false, nav: false, defaultTitle: "nav_title_welcome", crumbs: [] };
  }
  if (p === "/setup") {
    const known = opts.hasChildren;
    return {
      ...base,
      back: known,
      bottomNav: known,
      nav: known,
      defaultTitle: "nav_title_setup",
      crumbs: known ? [HOME_CRUMB, { key: "nav_title_children", to: "/children" }] : [],
    };
  }
  if (p.startsWith("/read/")) return { ...base, bottomNav: false, focus: true, defaultTitle: "nav_title_read" };
  if (p.startsWith("/checking/")) return { ...base, bottomNav: false, focus: true, defaultTitle: "nav_title_checking" };
  if (p === "/children") return { ...base, defaultTitle: "nav_title_children" };
  if (p.startsWith("/result/")) return { ...base, defaultTitle: "nav_title_result" };
  if (p === "/practice") return { ...base, defaultTitle: "nav_title_practice" };
  if (p === "/dashboard/all") {
    return {
      ...base,
      wide: true,
      defaultTitle: "nav_title_dashboard_all",
      crumbs: [HOME_CRUMB, { key: "nav_progress", to: "/dashboard" }],
    };
  }
  if (p === "/dashboard") return { ...base, wide: true, defaultTitle: "nav_title_dashboard" };
  if (p === "/settings") return { ...base, defaultTitle: "nav_title_settings" };
  // 404: top bar (back → home), no bottom nav.
  return { ...base, bottomNav: false, defaultTitle: "nav_title_notfound" };
}

/** Browser tab title, e.g. "अभ्यास · पढ़ो बोलो". */
export function documentTitle(pageTitle: string, appName: string): string {
  const t = pageTitle.trim();
  return t && t !== appName ? `${t} · ${appName}` : appName;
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
