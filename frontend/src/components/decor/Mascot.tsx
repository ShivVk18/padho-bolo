"use client";
import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { OwlSvg, type OwlMood, type OwlProps } from "./Owl";
import { OWL_ALT, owlImageSrc } from "./owlAssets";

/**
 * "उल्लू दीदी" mascot. Uses the illustrated owl images when they load and
 * falls back to the original inline-SVG owl (OwlSvg) if an image is missing.
 * Motion is gentle and disabled under prefers-reduced-motion.
 */
export function Owl({ mood, size = 160, className }: OwlProps) {
  const reduce = !!useReducedMotion();
  const [failed, setFailed] = useState<Partial<Record<OwlMood, boolean>>>({});

  if (failed[mood]) return <OwlSvg mood={mood} size={size} className={className} />;

  const animate = reduce
    ? undefined
    : mood === "listening"
      ? { rotate: [-3, 3, -3] }
      : mood === "happy"
        ? { y: [0, -10, 0] }
        : mood === "thinking"
          ? { rotate: [0, 2, 0], y: [0, -2, 0] }
          : { y: [0, -5, 0] };
  const duration = mood === "happy" ? 1.2 : mood === "listening" ? 2.4 : 3.2;

  return (
    <motion.img
      key={mood}
      src={owlImageSrc(mood)}
      alt={OWL_ALT[mood]}
      width={size}
      height={size}
      data-mood={mood}
      className={className}
      draggable={false}
      decoding="async"
      onError={() => setFailed((f) => ({ ...f, [mood]: true }))}
      style={{ width: size, height: size, objectFit: "contain", transformOrigin: "50% 100%" }}
      initial={reduce ? false : { opacity: 0, scale: 0.92 }}
      animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, ...animate }}
      transition={
        reduce
          ? { duration: 0 }
          : {
              opacity: { duration: 0.3 },
              scale: { duration: 0.3 },
              default: { duration, repeat: Infinity, ease: "easeInOut" },
            }
      }
    />
  );
}
