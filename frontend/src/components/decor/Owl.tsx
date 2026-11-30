"use client";
import { motion, useReducedMotion } from "framer-motion";
import { palette, periwinkleDeep } from "./palette";

export type OwlMood = "idle" | "listening" | "thinking" | "happy";

export interface OwlProps {
  mood: OwlMood;
  /** Width/height in px (default 160). */
  size?: number;
  className?: string;
}

const MOOD_LABEL: Record<OwlMood, string> = {
  idle: "उल्लू दीदी",
  listening: "उल्लू दीदी सुन रही हैं",
  thinking: "उल्लू दीदी जाँच रही हैं",
  happy: "उल्लू दीदी ख़ुश हैं",
};

const fillBox = { transformBox: "fill-box" as const };

/**
 * "उल्लू दीदी" — the Padho Bolo owl mascot (original artwork).
 * idle: blinks and bobs · listening: tilts head, sound rings · thinking: holds a magnifying glass ·
 * happy: wings up with sparkles. All motion is disabled under prefers-reduced-motion.
 */
export function OwlSvg({ mood, size = 160, className }: OwlProps) {
  const reduce = !!useReducedMotion();
  const loop = (duration: number, extra: Record<string, unknown> = {}) =>
    reduce ? undefined : { duration, repeat: Infinity, ease: "easeInOut" as const, ...extra };

  // Pupils look toward the action.
  const pupilDx = mood === "thinking" ? 4 : mood === "listening" ? -3 : 0;
  const pupilDy = mood === "thinking" ? 3 : 0;

  // Wing poses (degrees). Left wing pivots at its top-right (shoulder), right wing at its top-left.
  const leftWing = mood === "happy" ? 55 : mood === "listening" ? 70 : 0;
  const rightWing = mood === "happy" ? -55 : mood === "thinking" ? -35 : 0;

  const bodyAnimate = reduce
    ? undefined
    : mood === "listening"
      ? { rotate: [-5, 5, -5] }
      : mood === "happy"
        ? { y: [0, -8, 0] }
        : { y: [0, -4, 0] };

  return (
    <svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      role="img"
      aria-label={MOOD_LABEL[mood]}
      className={className}
      data-mood={mood}
      style={{ overflow: "visible" }}
    >
      {/* ground shadow */}
      <ellipse cx="100" cy="190" rx="48" ry="6" fill={palette.ink} opacity="0.08" />

      {mood === "listening" && (
        <g fill="none" stroke={palette.periwinkle} strokeWidth="4" strokeLinecap="round" data-part="sound-rings">
          {[0, 1, 2].map((i) => (
            <motion.path
              key={i}
              d={`M${30 - i * 10} ${66 - i * 6} Q${20 - i * 12} ${86} ${30 - i * 10} ${106 + i * 6}`}
              initial={false}
              animate={reduce ? { opacity: 0.7 } : { opacity: [0.15, 0.9, 0.15] }}
              transition={loop(1.6, { delay: i * 0.25 })}
            />
          ))}
        </g>
      )}

      <motion.g
        style={{ ...fillBox, transformOrigin: "50% 100%" }}
        animate={bodyAnimate}
        transition={loop(mood === "listening" ? 2.4 : mood === "happy" ? 1.2 : 3.2)}
      >
        {/* left wing */}
        <motion.path
          d="M54 104 C34 118 30 146 46 166 C56 156 62 134 60 110 Z"
          fill={periwinkleDeep}
          style={{ ...fillBox, transformOrigin: "100% 0%" }}
          initial={false}
          animate={
            reduce || mood !== "happy"
              ? { rotate: leftWing }
              : { rotate: [leftWing - 8, leftWing + 8, leftWing - 8] }
          }
          transition={reduce ? { duration: 0 } : mood === "happy" ? loop(0.9) : { duration: 0.4 }}
        />
        {/* right wing */}
        <motion.path
          d="M146 104 C166 118 170 146 154 166 C144 156 138 134 140 110 Z"
          fill={periwinkleDeep}
          style={{ ...fillBox, transformOrigin: "0% 0%" }}
          initial={false}
          animate={
            reduce || mood !== "happy"
              ? { rotate: rightWing }
              : { rotate: [rightWing + 8, rightWing - 8, rightWing + 8] }
          }
          transition={reduce ? { duration: 0 } : mood === "happy" ? loop(0.9) : { duration: 0.4 }}
        />

        {/* body with ear tufts */}
        <path
          d="M52 72 L44 28 L78 50 Q100 43 122 50 L156 28 L148 72 Q166 112 150 152 Q132 182 100 182 Q68 182 50 152 Q34 112 52 72 Z"
          fill={palette.periwinkle}
        />
        {/* pink flower on the left tuft (दीदी's hair clip) */}
        <g transform="translate(52 38)">
          {[0, 72, 144, 216, 288].map((a) => (
            <circle key={a} cx={Math.cos((a * Math.PI) / 180) * 5} cy={Math.sin((a * Math.PI) / 180) * 5} r="4" fill={palette.pink} />
          ))}
          <circle r="3" fill={palette.sunshine} />
        </g>
        {/* belly */}
        <ellipse cx="100" cy="140" rx="34" ry="36" fill={palette.cream} />
        <g fill="none" stroke={periwinkleDeep} strokeWidth="2.5" strokeLinecap="round" opacity="0.55">
          <path d="M84 128 q4 4 8 0" />
          <path d="M100 128 q4 4 8 0" />
          <path d="M92 142 q4 4 8 0" />
          <path d="M108 142 q4 4 8 0" />
          <path d="M84 156 q4 4 8 0" />
          <path d="M100 156 q4 4 8 0" />
        </g>
        {/* bindi */}
        <circle cx="100" cy="60" r="3.5" fill={palette.pink} />

        {/* eyes */}
        <circle cx="76" cy="86" r="23" fill={palette.sunshine} />
        <circle cx="124" cy="86" r="23" fill={palette.sunshine} />
        {mood === "happy" ? (
          <g fill="none" stroke={palette.ink} strokeWidth="4.5" strokeLinecap="round" data-part="happy-eyes">
            <path d="M64 90 Q76 76 88 90" />
            <path d="M112 90 Q124 76 136 90" />
          </g>
        ) : (
          <motion.g
            style={{ ...fillBox, transformOrigin: "50% 50%" }}
            animate={reduce ? undefined : { scaleY: [1, 1, 0.1, 1, 1] }}
            transition={loop(4.2, { times: [0, 0.9, 0.94, 0.98, 1], ease: "linear" })}
            data-part="eyes"
          >
            <circle cx="76" cy="86" r="17" fill={palette.card} />
            <circle cx="124" cy="86" r="17" fill={palette.card} />
            <circle cx={76 + pupilDx} cy={86 + pupilDy} r="8.5" fill={palette.ink} />
            <circle cx={124 + pupilDx} cy={86 + pupilDy} r="8.5" fill={palette.ink} />
            <circle cx={79 + pupilDx} cy={83 + pupilDy} r="2.6" fill={palette.card} />
            <circle cx={127 + pupilDx} cy={83 + pupilDy} r="2.6" fill={palette.card} />
          </motion.g>
        )}
        {/* cheeks */}
        <circle cx="56" cy="108" r="6" fill={palette.pink} opacity="0.75" />
        <circle cx="144" cy="108" r="6" fill={palette.pink} opacity="0.75" />
        {/* beak */}
        <path d="M93 100 L107 100 L100 113 Z" fill={palette.primary} strokeLinejoin="round" stroke={palette.primary} strokeWidth="2" />
        {/* feet */}
        <g fill={palette.primary}>
          <ellipse cx="86" cy="182" rx="9" ry="5" />
          <ellipse cx="114" cy="182" rx="9" ry="5" />
        </g>
      </motion.g>

      {mood === "thinking" && (
        <motion.g
          data-part="magnifier"
          style={{ ...fillBox, transformOrigin: "100% 100%" }}
          animate={reduce ? undefined : { rotate: [-8, 8, -8], x: [0, 3, 0] }}
          transition={loop(2.2)}
        >
          <line x1="168" y1="134" x2="186" y2="156" stroke={palette.primaryHover} strokeWidth="8" strokeLinecap="round" />
          <circle cx="156" cy="120" r="19" fill={palette.card} fillOpacity="0.55" stroke={palette.ink} strokeWidth="5" />
          <path d="M146 112 q5 -6 12 -5" fill="none" stroke={palette.card} strokeWidth="3" strokeLinecap="round" />
        </motion.g>
      )}

      {mood === "happy" && (
        <g data-part="sparkles">
          {[
            { x: 20, y: 40, c: palette.sunshine, s: 1, d: 0 },
            { x: 172, y: 30, c: palette.pink, s: 0.8, d: 0.3 },
            { x: 184, y: 96, c: palette.primary, s: 0.7, d: 0.6 },
            { x: 8, y: 110, c: palette.periwinkle, s: 0.7, d: 0.9 },
          ].map((p) => (
            <motion.path
              key={`${p.x}-${p.y}`}
              d="M0 -12 C1 -4 4 -1 12 0 C4 1 1 4 0 12 C-1 4 -4 1 -12 0 C-4 -1 -1 -4 0 -12 Z"
              fill={p.c}
              transform={`translate(${p.x} ${p.y}) scale(${p.s})`}
              initial={false}
              animate={reduce ? { opacity: 1 } : { opacity: [0.2, 1, 0.2] }}
              transition={loop(1.4, { delay: p.d })}
            />
          ))}
        </g>
      )}
    </svg>
  );
}
