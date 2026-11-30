"use client";
import { motion, useReducedMotion } from "framer-motion";
import { palette } from "./palette";

export type DoodleType = "star" | "heart" | "squiggle" | "arrow" | "sparkle";

export interface DoodleProps {
  type: DoodleType;
  color?: string;
  /** Width/height in px (default 28). */
  size?: number;
  className?: string;
}

const DEFAULT_COLOR: Record<DoodleType, string> = {
  star: palette.sunshine,
  heart: palette.pink,
  squiggle: palette.periwinkle,
  arrow: palette.ink,
  sparkle: palette.primary,
};

function Shape({ type, color }: { type: DoodleType; color: string }) {
  switch (type) {
    case "star":
      return (
        <path
          d="M12 2.5 L14.6 8.6 L21.2 9.2 L16.2 13.5 L17.7 20 L12 16.6 L6.3 20 L7.8 13.5 L2.8 9.2 L9.4 8.6 Z"
          fill={color}
          stroke={color}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      );
    case "heart":
      return (
        <path
          d="M12 20.5 C6 16.4 2.5 13 2.5 8.8 C2.5 5.9 4.7 3.8 7.4 3.8 C9.4 3.8 11 5 12 6.6 C13 5 14.6 3.8 16.6 3.8 C19.3 3.8 21.5 5.9 21.5 8.8 C21.5 13 18 16.4 12 20.5 Z"
          fill={color}
        />
      );
    case "squiggle":
      return (
        <path
          d="M2 14 C4.5 8 7.5 8 9.5 13 S14.5 18.5 16.5 12.5 S20.5 7.5 22.5 11"
          fill="none"
          stroke={color}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      );
    case "arrow":
      return (
        <g fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 19 C6 11 12 7.5 20 8" />
          <path d="M15.5 4.5 L20.2 8 L16 12" />
        </g>
      );
    case "sparkle":
      return (
        <path
          d="M12 2 C12.8 7.6 16.4 11.2 22 12 C16.4 12.8 12.8 16.4 12 22 C11.2 16.4 7.6 12.8 2 12 C7.6 11.2 11.2 7.6 12 2 Z"
          fill={color}
        />
      );
  }
}

/** Hand-drawn style doodle. Purely decorative; gently wiggles / twinkles unless reduced motion is requested. */
export function Doodle({ type, color, size = 28, className }: DoodleProps) {
  const reduce = useReducedMotion();
  const twinkle = type === "star" || type === "sparkle";
  const animate = reduce
    ? undefined
    : twinkle
      ? { scale: [1, 0.82, 1], rotate: [0, 10, 0] }
      : { rotate: [-4, 4, -4] };
  return (
    <motion.svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className={className}
      style={{ pointerEvents: "none", overflow: "visible" }}
      data-decor={`doodle-${type}`}
      animate={animate}
      transition={reduce ? undefined : { duration: twinkle ? 2.4 : 3.2, repeat: Infinity, ease: "easeInOut" }}
    >
      <Shape type={type} color={color ?? DEFAULT_COLOR[type]} />
    </motion.svg>
  );
}
