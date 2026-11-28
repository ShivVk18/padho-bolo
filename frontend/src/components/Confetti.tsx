import { useMemo, type CSSProperties } from "react";
import { useReducedMotion } from "framer-motion";

const COLORS = ["#F59E0B", "#8E9BFF", "#F4A7C0", "#FAD565", "#22C55E"];

/** Light DOM confetti burst (pure CSS animation). Renders nothing under reduced motion. */
export function Confetti({ pieces = 28 }: { pieces?: number }) {
  const reduce = useReducedMotion();
  const items = useMemo(
    () =>
      Array.from({ length: pieces }, (_, i) => ({
        left: (i * 37) % 100,
        delay: ((i * 53) % 60) / 100,
        dur: 1.8 + ((i * 29) % 12) / 10,
        size: 6 + (i % 4) * 2,
        color: COLORS[i % COLORS.length],
        round: i % 3 === 0,
        drift: ((i * 17) % 40) - 20,
      })),
    [pieces],
  );
  if (reduce) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden" aria-hidden="true" data-testid="confetti">
      {items.map((p, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={
            {
              left: `${p.left}%`,
              width: p.size,
              height: p.round ? p.size : p.size * 1.6,
              background: p.color,
              borderRadius: p.round ? "50%" : 2,
              animationDelay: `${p.delay}s`,
              animationDuration: `${p.dur}s`,
              "--drift": `${p.drift}vw`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
