// Navigation bookkeeping for the router seam (lib/router.tsx), kept free of React / Next imports so it
// can be installed from src/instrumentation-client.ts, i.e. BEFORE Next.js registers its own popstate
// listener. Listeners on window run in registration order, so ours sees a browser/hardware back (or
// forward) first and can stop it before Next renders another page (and unmounts a reading in progress).

// ---------------------------------------------------------------- in-app history stack
const STACK_KEY = "padho-bolo:nav-stack";
let memoryStack: string[] = [];
let nextIsReplace = false;
let lastWasPop = false;
let currentPathname = "/";
/** Navigation API index of the current entry (direction of a popstate); -1 when unsupported. */
let lastIndex = -1;

export const pathOf = (to: string) => to.split(/[?#]/)[0] || "/";

function entryIndex(): number {
  const nav = (window as unknown as { navigation?: { currentEntry?: { index: number } } }).navigation;
  return nav?.currentEntry?.index ?? -1;
}

function readStack(): string[] {
  try {
    const raw = window.sessionStorage.getItem(STACK_KEY);
    return raw ? (JSON.parse(raw) as string[]) : memoryStack;
  } catch {
    return memoryStack;
  }
}

function writeStack(s: string[]) {
  memoryStack = s.slice(-50);
  try {
    window.sessionStorage.setItem(STACK_KEY, JSON.stringify(memoryStack));
  } catch {
    /* private mode: memory only */
  }
}

/** The next URL change comes from a replace (so it overwrites the top of the stack). */
export function markReplace(replace: boolean) {
  nextIsReplace = replace;
}

export function markPop() {
  lastWasPop = true;
}

/** Blockers lifted for an approved navigation come back once the URL has actually changed. */
let restoreOnNextTrack: (() => void)[] = [];

/** Called on every URL change (pathname + search). */
export function track(pathname: string, search: string) {
  currentPathname = pathname;
  if (typeof window !== "undefined") lastIndex = entryIndex();
  const url = pathname + search;
  const s = readStack();
  const top = s[s.length - 1];
  if (top === url) {
    /* refresh or same URL */
  } else if (s.length === 0) s.push(url);
  else if (nextIsReplace) s[s.length - 1] = url;
  else if (lastWasPop && s[s.length - 2] === url) s.pop();
  else s.push(url);
  nextIsReplace = false;
  lastWasPop = false;
  writeStack(s);
  const restore = restoreOnNextTrack;
  restoreOnNextTrack = [];
  restore.forEach((r) => r());
}

/** Is there an in-app page to go back to (else the top-bar back uses the logical parent)? */
export function canGoBack(): boolean {
  if (typeof window === "undefined") return false;
  return readStack().length > 1;
}

export function previousPath(): string {
  const s = readStack();
  return pathOf(s[s.length - 2] ?? "/");
}

// ---------------------------------------------------------------- blockers
export interface BlockerArgs {
  currentLocation: { pathname: string };
  nextLocation: { pathname: string };
}
export type BlockerFunction = (args: BlockerArgs) => boolean;

interface Registered {
  fn: BlockerFunction;
  block: (go: () => void) => void;
}
const blockers = new Map<string, Registered>();

export function registerBlocker(id: string, entry: Registered): () => void {
  blockers.set(id, entry);
  return () => {
    if (blockers.get(id) === entry) blockers.delete(id);
  };
}

/** Lift one blocker while its approved navigation runs; it returns after the next URL change. */
export function suspendBlocker(id: string) {
  const saved = blockers.get(id);
  if (!saved) return;
  blockers.delete(id);
  restoreOnNextTrack.push(() => {
    if (!blockers.has(id)) blockers.set(id, saved);
  });
}

function findBlocker(nextPath: string): Registered | undefined {
  const args = { currentLocation: { pathname: currentPathname }, nextLocation: { pathname: nextPath } };
  for (const b of blockers.values()) if (b.fn(args)) return b;
  return undefined;
}

/** In-app navigation: true when a blocker took it (it will call `go` on proceed). */
export function guarded(nextPath: string, go: () => void): boolean {
  if (typeof window === "undefined") return false;
  const b = findBlocker(nextPath);
  if (!b) return false;
  b.block(go);
  return true;
}

let swallowNextPop = false;
let swallowTimer: ReturnType<typeof setTimeout> | undefined;
/** The parent said "हाँ": let exactly the next popstate through to Next.js. */
let allowNextPop = false;
let installed = false;

/** Browser / Android back or forward while a blocker is active: undo the step before Next renders it, then ask. */
export function installPopGuard() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  currentPathname = window.location.pathname;
  lastIndex = entryIndex();
  // A fresh document load (link from another site, typed URL, bookmark) starts a new in-app history:
  // the top-bar back must never step out of the app. A reload keeps it (like history.state.idx did).
  try {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (nav?.type !== "reload") writeStack([]);
  } catch {
    /* keep */
  }
  window.addEventListener("popstate", (e) => {
    if (swallowNextPop) {
      swallowNextPop = false;
      clearTimeout(swallowTimer);
      e.stopImmediatePropagation();
      return;
    }
    if (allowNextPop) {
      allowNextPop = false;
      lastWasPop = true;
      return; // Next.js handles it
    }
    const b = findBlocker(window.location.pathname);
    if (!b) {
      lastWasPop = true;
      return;
    }
    // Which way did the browser move? (Navigation API; a plain back when unknown.)
    const now = entryIndex();
    const delta = lastIndex >= 0 && now >= 0 && now !== lastIndex ? now - lastIndex : -1;
    // Registered before Next's listener: the screen never unmounts. Undo the step and ask.
    e.stopImmediatePropagation();
    swallowNextPop = true;
    clearTimeout(swallowTimer);
    // If the undo never produces a popstate (no entry there), don't swallow a later real one.
    swallowTimer = setTimeout(() => (swallowNextPop = false), 1000);
    window.history.go(-delta);
    b.block(() => {
      allowNextPop = true;
      window.history.go(delta);
    });
  });
}
