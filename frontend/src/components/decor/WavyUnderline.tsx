"use client";
import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { palette } from "./palette";

export interface WavyUnderlineProps {
  color?: string;
  className?: string;
  children?: ReactNode;
}

/** Inline wrapper that draws a hand-drawn wavy line under its children (draws itself in on first view). */
export function WavyUnderline({ color = palette.primary, className, children }: WavyUnderlineProps) {
  const reduce = useReducedMotion();
  return (
    <span
      className={className}
      style={{ position: "relative", display: "inline-block", whiteSpace: "nowrap", paddingBottom: "0.12em" }}
    >
      <span style={{ position: "relative", zIndex: 1 }}>{children}</span>
      <svg
        viewBox="0 0 120 12"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
        data-decor="wavy-underline"
        style={{
          position: "absolute",
          left: 0,
          bottom: "-0.12em",
          width: "100%",
          height: "0.34em",
          minHeight: 6,
          overflow: "visible",
          pointerEvents: "none",
        }}
      >
        <motion.path
          initial={reduce ? false : { pathLength: 0, opacity: 0 }}
          whileInView={{ pathLength: 1, opacity: 1 }}
          viewport={{ once: true, amount: 0.8 }}
          transition={{ duration: 1.1, ease: [0.65, 0, 0.35, 1], delay: 0.45 }}
          d="M2 7 C12 1 20 1 30 6 S48 11 58 6 S76 1 86 6 S104 11 118 5"
          fill="none"
          stroke={color}
          strokeWidth="3.5"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </span>
  );
}
