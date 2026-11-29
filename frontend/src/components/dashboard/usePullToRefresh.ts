import { useEffect, useRef, useState } from "react";

const THRESHOLD = 70;

/**
 * Simple touch pull-to-refresh: when the page is scrolled to the top and the finger is pulled
 * down by more than 70 px, `onRefresh` runs on release. Returns the current pull distance (0..1).
 */
export function usePullToRefresh(onRefresh: () => void, enabled = true): { pull: number; armed: boolean } {
  const start = useRef<number | null>(null);
  const [dist, setDist] = useState(0);
  const distRef = useRef(0);
  const cb = useRef(onRefresh);
  useEffect(() => {
    cb.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    if (!enabled) return;
    const onStart = (e: TouchEvent) => {
      start.current = window.scrollY <= 0 && e.touches.length === 1 ? e.touches[0].clientY : null;
    };
    const onMove = (e: TouchEvent) => {
      if (start.current === null) return;
      const d = e.touches[0].clientY - start.current;
      distRef.current = d > 0 ? Math.min(d, THRESHOLD * 1.6) : 0;
      setDist(distRef.current);
    };
    const onEnd = () => {
      if (distRef.current >= THRESHOLD) cb.current();
      distRef.current = 0;
      setDist(0);
      start.current = null;
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [enabled]);

  return { pull: Math.min(1, dist / THRESHOLD), armed: dist >= THRESHOLD };
}
