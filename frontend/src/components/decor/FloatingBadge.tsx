import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { palette } from "./palette";

export interface FloatingBadgeProps {
  /** Background colour of the pill (default white). Text is always ink for contrast. */
  color?: string;
  /** Delay in seconds before the float loop starts (stagger several badges). */
  delay?: number;
  className?: string;
  children?: ReactNode;
}

/** Pill badge that floats gently up and down. Static under prefers-reduced-motion. */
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
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={reduce ? { opacity: 1 } : { opacity: 1, y: [0, -7, 0] }}
      transition={
        reduce
          ? undefined
          : {
              opacity: { duration: 0.4, delay },
              y: { duration: 3.2, repeat: Infinity, ease: "easeInOut", delay },
            }
      }
    >
      {children}
    </motion.span>
  );
}
