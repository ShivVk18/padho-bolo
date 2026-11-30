// Seam (owned by Agent 3). Full-screen level-up celebration: confetti, happy owl, spoken
// "बधाई हो! {name} अब लेवल {n} पर है!". Shown ONCE per attemptId (seen ids in localStorage,
// guarded). Result screen (Agent 1) renders it when result.level_change?.direction === "up".
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Confetti } from "@/components/Confetti";
import { Owl } from "@/components/decor";
import { Pill } from "@/components/ui";
import { useI18n } from "@/i18n";
import { levelUpSeen, markLevelUpSeen } from "@/lib/practice";
import { speaker } from "@/lib/tts";
import { useApp } from "@/state/context";
import { Icon } from "@/components/Icon";

export interface LevelUpCelebrationProps {
  childName: string;
  level: number;
  attemptId: string;
  onDone?: () => void;
}

export function LevelUpCelebration({ childName, level, attemptId, onDone }: LevelUpCelebrationProps) {
  const { t } = useI18n();
  const { say } = useApp();
  const reduce = useReducedMotion();
  // Decided once on first render, so StrictMode's double effects don't hide it.
  const [open, setOpen] = useState(() => !levelUpSeen(attemptId));
  const message = t("learn_levelUp", { name: childName, n: level });

  useEffect(() => {
    if (!open) return;
    markLevelUpSeen(attemptId);
    const timer = setTimeout(() => void say(message), 300);
    return () => clearTimeout(timer);
  }, [open, attemptId, message, say]);

  if (!open) return null;

  const close = () => {
    speaker.cancel();
    setOpen(false);
    onDone?.();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="levelup-title"
      data-testid="level-up"
      className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-6 bg-cream/95 px-4 text-center"
      onKeyDown={(e) => e.key === "Escape" && close()}
    >
      <Confetti pieces={40} />
      <motion.div
        initial={reduce ? false : { scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 220, damping: 14 }}
        className="flex flex-col items-center gap-4"
      >
        <Owl mood="happy" size={180} />
        <p
          aria-hidden="true"
          className="flex h-28 w-28 items-center justify-center rounded-full bg-primary font-heading text-6xl font-bold text-on-primary shadow-card ring-8 ring-sunshine"
        >
          {level}
        </p>
        <h2 id="levelup-title" className="max-w-md font-heading text-3xl font-bold leading-snug">
          <Icon name="party" /> {message}
        </h2>
      </motion.div>
      <Pill autoFocus onClick={close} className="min-w-56" icon={<span aria-hidden="true"><Icon name="arrow" /></span>}>
        {t("learn_levelUpDone")}
      </Pill>
    </div>
  );
}
