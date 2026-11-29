// UI preferences in localStorage (never children's data). Every access is guarded:
// storage can be unavailable in private mode or when blocked.
import type { Child } from "@contracts/types";
import type { Lang } from "@/i18n";

export interface Prefs {
  lang: Lang;
  rate: number;
  consent: boolean;
  /** selected child id per storage scope */
  childId: { server?: number; local?: number };
}

const KEY = "padho-bolo:prefs";
export const DEFAULT_PREFS: Prefs = { lang: "hi", rate: 0.9, consent: false, childId: {} };

export function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSet(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* storage unavailable — prefs just won't persist */
  }
}

export function loadPrefs(): Prefs {
  const raw = safeGet(KEY);
  if (!raw) return { ...DEFAULT_PREFS, childId: {} };
  try {
    const p = JSON.parse(raw) as Partial<Prefs>;
    return {
      lang: p.lang === "en" ? "en" : "hi",
      rate: typeof p.rate === "number" && p.rate >= 0.5 && p.rate <= 1.5 ? p.rate : DEFAULT_PREFS.rate,
      consent: p.consent === true,
      childId: typeof p.childId === "object" && p.childId ? p.childId : {},
    };
  } catch {
    return { ...DEFAULT_PREFS, childId: {} };
  }
}

export function savePrefs(p: Prefs): void {
  safeSet(KEY, JSON.stringify(p));
}

export function clearPrefs(): void {
  safeSet(KEY, null);
}

// ---- server children cache (contracts/ownership.md "Offline fallback") ----------------------
// The last server children list, so the offline (local) engine keeps the same children and ids.

export const CHILDREN_CACHE_KEY = "padho-bolo:children-cache";

function isChild(x: unknown): x is Child {
  if (!x || typeof x !== "object") return false;
  const c = x as Partial<Child>;
  return typeof c.id === "number" && typeof c.name === "string" && typeof c.grade === "number";
}

export function loadChildrenCache(): Child[] {
  const raw = safeGet(CHILDREN_CACHE_KEY);
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    return Array.isArray(list) ? list.filter(isChild) : [];
  } catch {
    return [];
  }
}

export function saveChildrenCache(list: Child[]): void {
  safeSet(CHILDREN_CACHE_KEY, JSON.stringify(list));
}

export function clearChildrenCache(): void {
  safeSet(CHILDREN_CACHE_KEY, null);
}
