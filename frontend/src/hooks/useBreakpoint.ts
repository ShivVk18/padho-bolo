// Responsive layout tier (one component tree; the shell picks its chrome from this).
//   mobile  < 768px   top bar + content + bottom tab bar
//   tablet  768–1023  80px icon rail
//   desktop ≥ 1024    264px sidebar + 72px top bar
// Rendering per tier (instead of CSS-hiding duplicates) keeps exactly one back button, one nav, etc.
// in the DOM, which screen readers and tests rely on. Without matchMedia (jsdom) → "mobile".
import { useSyncExternalStore } from "react";

export type Tier = "mobile" | "tablet" | "desktop";

const MD = "(min-width: 768px)";
const LG = "(min-width: 1024px)";

function mq(q: string): MediaQueryList | null {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(q) : null;
}

function read(): Tier {
  if (mq(LG)?.matches) return "desktop";
  if (mq(MD)?.matches) return "tablet";
  return "mobile";
}

function subscribe(cb: () => void): () => void {
  const lists = [mq(MD), mq(LG)].filter((l): l is MediaQueryList => !!l);
  lists.forEach((l) => l.addEventListener?.("change", cb));
  return () => lists.forEach((l) => l.removeEventListener?.("change", cb));
}

export function useBreakpoint(): Tier {
  return useSyncExternalStore(subscribe, read, () => "mobile");
}
