import { motion, useReducedMotion } from "framer-motion";
import { Owl } from "@/components/decor";

/** The owl listens: a soft periwinkle halo grows with the mic level (0..1). */
export function ListeningOwl({ level, listening, size = 96 }: { level: number; listening: boolean; size?: number }) {
  const reduce = useReducedMotion();
  const scale = listening ? 1 + Math.min(1, level * 1.4) * 0.35 : 1;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} aria-hidden="true">
      {listening && (
        <motion.span
          className="absolute inset-0 rounded-full bg-periwinkle/35"
          animate={{ scale: reduce ? 1.1 : scale }}
          transition={{ type: "spring", stiffness: 260, damping: 18 }}
          data-testid="owl-halo"
        />
      )}
      <div className="relative">
        <Owl mood={listening ? "listening" : "idle"} size={size} />
      </div>
    </div>
  );
}
