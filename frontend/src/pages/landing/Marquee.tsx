import { useId, type ReactNode } from "react";

/**
 * A row of zig-zag "teeth" used as a section edge. `direction="down"` points the
 * teeth downward (sits under a band of `color`); "up" points them upward (sits on top).
 */
export function ZigZagEdge({
  color,
  direction = "down",
  size = 14,
  className = "",
}: {
  color: string;
  direction?: "up" | "down";
  size?: number;
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  const w = size * 2;
  const d = direction === "down" ? `M0 0 L${size} ${size} L${w} 0 Z` : `M0 ${size} L${size} 0 L${w} ${size} Z`;
  return (
    <svg aria-hidden="true" focusable="false" className={`block w-full ${className}`} height={size} preserveAspectRatio="none">
      <defs>
        <pattern id={`zz-${id}`} width={w} height={size} patternUnits="userSpaceOnUse">
          <path d={d} fill={color} />
        </pattern>
      </defs>
      <rect width="100%" height={size} fill={`url(#zz-${id})`} />
    </svg>
  );
}

export interface MarqueeProps {
  items: ReactNode[];
  /** Band background. */
  bg: string;
  /** Text colour. */
  fg: string;
  /** Separator glyph colour. */
  accent: string;
  /** Seconds for one full loop (lower = faster). */
  speed?: number;
  reverse?: boolean;
  /** Draw zig-zag teeth on these edges. */
  edges?: "bottom" | "both" | "none";
  className?: string;
  label: string;
}

/**
 * Infinitely scrolling ribbon with zig-zag edges. Content is duplicated for a seamless
 * loop; the duplicate is hidden from assistive tech. Pauses on hover; static under
 * prefers-reduced-motion (see .marquee-track in index.css).
 */
export function Marquee({ items, bg, fg, accent, speed = 38, reverse = false, edges = "bottom", className = "", label }: MarqueeProps) {
  const row = (hidden: boolean) => (
    <ul className="flex shrink-0 items-center" aria-hidden={hidden || undefined}>
      {items.map((it, i) => (
        <li key={i} className="flex items-center whitespace-nowrap px-6 text-[15px] font-bold tracking-wide sm:text-base">
          {it}
          <span aria-hidden="true" className="ml-12 text-lg" style={{ color: accent }}>
            ✦
          </span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className={`relative ${className}`} role="region" aria-label={label}>
      {edges === "both" && <ZigZagEdge color={bg} direction="up" />}
      <div className="marquee group overflow-hidden py-3" style={{ background: bg, color: fg }}>
        <div
          className="marquee-track flex w-max group-hover:[animation-play-state:paused]"
          style={{ animationDuration: `${speed}s`, animationDirection: reverse ? "reverse" : "normal" }}
        >
          {row(false)}
          {row(true)}
        </div>
      </div>
      {edges !== "none" && <ZigZagEdge color={bg} direction="down" />}
    </div>
  );
}
