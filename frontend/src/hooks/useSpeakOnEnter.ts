import { useEffect } from "react";
import { speaker } from "@/lib/tts";
import { useApp } from "@/state/context";

/** Speaks `text` when a screen mounts (or the text/language changes); stops on leave. */
export function useSpeakOnEnter(text: string | null | undefined, enabled = true): void {
  const { say } = useApp();
  useEffect(() => {
    if (!enabled || !text) return;
    // Small delay so quick route changes don't stutter.
    const t = setTimeout(() => void say(text), 250);
    return () => {
      clearTimeout(t);
      speaker.cancel();
    };
  }, [text, enabled, say]);
}
