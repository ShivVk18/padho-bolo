"use client";
import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { palette } from "./palette";

export interface FloatingBadgeProps {
  /** Background colour of the pill (default white). Text is always ink for contrast. */
  color?: string;
  /** Delay in seconds before the one-time fade-in (stagger several badges). */
  delay?: number;
  className?: string;
  children?: ReactNode;
}

/**
 * Information pill (e.g. "+5 शब्द"). Deliberately STATIC: no floating/bobbing loop —
 * at most a single gentle fade-in, and none under prefers-reduced-motion.
 */
export function FloatingBadge({ color = palette.card, delay = 0, className, children }: FloatingBadgeProps) {
  const reduce = useReducedMotion();
  return (
    <motion.span
      className={className}
      data-decor="floating-badge"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "0.35em",
        padding: "0.45em 1em",
        borderRadius: 9999,
        background: color,
        color: palette.ink,
        fontWeight: 700,
        lineHeight: 1.2,
        whiteSpace: "nowrap",
        boxShadow: "0 8px 24px rgba(30,27,46,0.12)",
      }}
      initial={reduce ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : { duration: 0.4, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.span>
  );
}
