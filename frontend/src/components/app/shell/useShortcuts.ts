// Global keyboard shortcuts: R = replay the page's spoken message, ? = toggle the help popover.
import { useEffect } from "react";
import { useApp } from "@/state/context";
import { useScreenMetaStore } from "./screenMeta";

function typing(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

/** Global keys. Mounted once by the app shell. */
export function useShortcuts(onHelp: () => void): void {
  const { say } = useApp();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (e.key === "r" || e.key === "R") {
        const speak = useScreenMetaStore.getState().meta.speak;
        if (speak) {
          e.preventDefault();
          void say(speak);
        }
      } else if (e.key === "?") {
        e.preventDefault();
        onHelp();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [say, onHelp]);
}

