import { palette } from "./palette";

export interface BlobProps {
  /** Fill colour (defaults to palette pink). */
  color?: string;
  /** Shape variant. */
  variant?: 1 | 2 | 3;
  /** Use for absolute positioning / sizing, e.g. "absolute -top-10 -left-10 w-64". */
  className?: string;
}

const PATHS: Record<1 | 2 | 3, string> = {
  1: "M100 18 C140 14 178 40 182 84 C186 128 160 172 112 180 C64 188 22 160 18 116 C14 72 60 22 100 18Z",
  2: "M96 14 C130 10 170 30 176 70 C182 104 196 132 172 160 C148 188 96 190 62 172 C28 154 10 118 22 84 C34 50 62 18 96 14Z",
  3: "M108 20 C150 26 186 62 178 104 C170 146 140 184 96 182 C52 180 16 150 20 108 C24 70 40 52 60 36 C76 24 90 18 108 20Z",
};

/** Soft organic background shape. Purely decorative. */
export function Blob({ color = palette.pink, variant = 1, className }: BlobProps) {
  return (
    <svg
      viewBox="0 0 200 200"
      aria-hidden="true"
      focusable="false"
      className={className}
      style={{ pointerEvents: "none" }}
      data-decor="blob"
    >
      <path d={PATHS[variant]} fill={color} />
    </svg>
  );
}
