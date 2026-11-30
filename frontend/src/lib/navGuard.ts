// Navigation bookkeeping for the router seam (lib/router.tsx), kept free of React / Next imports so it
// can be installed from src/instrumentation-client.ts, i.e. BEFORE Next.js registers its own popstate
// listener. Listeners on window run in registration order, so ours sees a browser/hardware back first
// and can stop it before Next renders the previous page (and unmounts a reading in progress).

// ---------------------------------------------------------------- in-app history stack
const STACK_KEY = "padho-bolo:nav-stack";
let memoryStack: string[] = [];
let nextIsReplace = false;
let lastWasPop = false;
let currentPathname = "/";

export const pathOf = (to: string) => to.split(/[?#]/)[0] || "/";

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

/** Called on every URL change (pathname + search). */
export function track(pathname: string, search: string) {
  currentPathname = pathname;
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

/** Temporarily lift one blocker while its approved navigation runs. */
export function suspendBlocker(id: string): () => void {
  const saved = blockers.get(id);
  blockers.delete(id);
  return () => {
    if (saved && !blockers.has(id)) blockers.set(id, saved);
  };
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
let installed = false;

/** Browser / Android back while a blocker is active: undo the step before Next renders it, then ask. */
export function installPopGuard() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  currentPathname = window.location.pathname;
  window.addEventListener("popstate", (e) => {
    if (swallowNextPop) {
      swallowNextPop = false;
      e.stopImmediatePropagation();
      return;
    }
    const b = findBlocker(window.location.pathname);
    if (!b) {
      lastWasPop = true;
      return;
    }
    // Registered before Next's listener: the screen never unmounts. Step forward again and ask.
    e.stopImmediatePropagation();
    swallowNextPop = true;
    window.history.go(1);
    b.block(() => {
      lastWasPop = true;
      window.history.go(-1);
    });
  });
}
