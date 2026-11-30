import { useEffect, useRef, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Owl } from "@/components/decor";
import { NoVoiceNote, Pill } from "@/components/ui";
import { useI18n } from "@/i18n";
import { useApp } from "@/state/context";
import { useBackGuardStore } from "./backGuardStore";
import { Icon } from "@/components/Icon";

/** Big spoken yes / no dialog (≥ 64 px buttons). Speaks `speak` when it opens. Escape = no. */
export function ConfirmDialog({
  title,
  speak,
  yesLabel,
  noLabel,
  onYes,
  onNo,
  busy,
  children,
}: {
  title: string;
  speak: string;
  yesLabel?: string;
  noLabel?: string;
  onYes: () => void;
  onNo: () => void;
  busy?: boolean;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  const { say } = useApp();
  const reduce = useReducedMotion();
  const boxRef = useRef<HTMLDivElement>(null);
  const noFn = useRef(onNo);
  useEffect(() => {
    noFn.current = onNo;
  });

  useEffect(() => {
    void say(speak);
    boxRef.current?.querySelector<HTMLButtonElement>("[data-confirm-no]")?.focus();
  }, [say, speak]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") noFn.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-4 sm:items-center" data-testid="confirm-dialog">
      <motion.div
        ref={boxRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        initial={reduce ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2 }}
        className="flex w-full max-w-md flex-col items-center gap-4 rounded-card bg-cream p-6 text-center shadow-card"
      >
        <Owl mood="thinking" size={110} />
        <h2 id="confirm-title" className="font-heading text-3xl font-bold">
          {title}
        </h2>
        {children}
        <NoVoiceNote text={speak} />
        <div className="flex w-full gap-3">
          <Pill data-confirm-no tone="soft" className="flex-1" onClick={onNo} icon={<span aria-hidden="true"><Icon name="hand" /></span>}>
            {noLabel ?? t("nav_no")}
          </Pill>
          <Pill tone="danger" className="flex-1" onClick={onYes} disabled={busy} icon={<span aria-hidden="true"><Icon name="check" /></span>}>
            {yesLabel ?? t("nav_yes")}
          </Pill>
        </div>
      </motion.div>
    </div>
  );
}

/** The "पढ़ना रोकें?" confirm for useBackGuard. Rendered once by the shell. */
export function BackGuardDialog() {
  const prompt = useBackGuardStore((s) => s.prompt);
  const { t } = useI18n();
  if (!prompt) return null;
  return (
    <ConfirmDialog
      title={t("nav_stop_title")}
      speak={t("nav_stop_speak")}
      onYes={prompt.confirm}
      onNo={prompt.cancel}
    />
  );
}
