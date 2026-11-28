import type { ReactNode } from "react";
import { palette } from "./palette";

export interface WavyUnderlineProps {
  color?: string;
  className?: string;
  children?: ReactNode;
}

/** Inline wrapper that draws a hand-drawn wavy line under its children. */
export function WavyUnderline({ color = palette.primary, className, children }: WavyUnderlineProps) {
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
        <path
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
