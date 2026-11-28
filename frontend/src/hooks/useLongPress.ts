import { useCallback, useRef } from "react";

/** Returns pointer handlers that fire `onLongPress` after `ms` of continuous press. */
export function useLongPress(onLongPress: () => void, ms = 800) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const fired = useRef(false);
  const clear = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = undefined;
  }, []);
  const start = useCallback(() => {
    fired.current = false;
    clear();
    timer.current = setTimeout(() => {
      fired.current = true;
      onLongPress();
    }, ms);
  }, [clear, ms, onLongPress]);
  return {
    onPointerDown: start,
    onPointerUp: clear,
    onPointerLeave: clear,
    onPointerCancel: clear,
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    /** true if the last press was a long press (use to swallow the click) */
    wasLongPress: () => fired.current,
  };
}
