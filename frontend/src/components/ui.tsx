import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Owl, type OwlMood } from "@/components/decor";
import { speaker } from "@/lib/tts";
import { useI18n } from "@/i18n";
import { useApp } from "@/state/context";

function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

function SpeakerIcon({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" />
      <path d="M16.5 8.5a5 5 0 0 1 0 7" />
      <path d="M19 6a8.5 8.5 0 0 1 0 12" />
    </svg>
  );
}

export function MicIcon({ size = 48 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
    </svg>
  );
}

export function StopIcon({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="3" fill="currentColor" />
    </svg>
  );
}

/** Round replay button: speaks `text` again. */
export function SpeakerButton({ text, label, className }: { text: string; label?: string; className?: string }) {
  const { t } = useI18n();
  const { say } = useApp();
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => speaker.onSpeakingChange(setSpeaking), []);
  return (
    <button
      type="button"
      onClick={() => void say(text)}
      aria-label={label ?? t("replay")}
      title={label ?? t("replay")}
      className={cx(
        "inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-card text-ink shadow-card transition active:scale-95",
        speaking && "ring-4 ring-sunshine",
        className,
      )}
    >
      <SpeakerIcon />
    </button>
  );
}

type PillProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: "primary" | "periwinkle" | "soft" | "green" | "danger";
  icon?: ReactNode;
};

/** Big pill button (≥ 64px tall). */
export function Pill({ tone = "primary", icon, className, children, ...rest }: PillProps) {
  const tones: Record<NonNullable<PillProps["tone"]>, string> = {
    primary: "bg-primary text-on-primary hover:bg-primary-hover",
    periwinkle: "bg-periwinkle text-ink hover:brightness-95",
    soft: "bg-card text-ink hover:bg-soft",
    green: "bg-correct text-white hover:brightness-95",
    danger: "bg-[#FDE2E2] text-[#991B1B] hover:brightness-95",
  };
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        "inline-flex min-h-16 items-center justify-center gap-3 rounded-full px-7 font-heading text-xl font-semibold shadow-card transition active:scale-[0.97] disabled:opacity-50",
        tones[tone],
        className,
      )}
    >
      {icon}
      {children}
    </button>
  );
}

/** Owl mascot with a speech bubble. */
export function OwlSays({
  mood,
  children,
  size = 120,
  className,
}: {
  mood: OwlMood;
  children?: ReactNode;
  size?: number;
  className?: string;
}) {
  return (
    <div className={cx("flex items-end gap-2", className)}>
      <Owl mood={mood} size={size} className="shrink-0" />
      {children && (
        <div className="relative mb-6 rounded-card rounded-bl-md bg-card px-4 py-3 font-heading text-lg leading-snug text-ink shadow-card">
          {children}
        </div>
      )}
    </div>
  );
}

/** Animated sound-wave bars. `level` 0..1; when `level` is undefined bars animate on their own. */
export function SoundWave({ level, active = true }: { level?: number; active?: boolean }) {
  const reduce = useReducedMotion();
  const bars = [0.5, 0.8, 1, 0.7, 0.9, 0.6, 0.85, 0.55, 0.75];
  return (
    <div className="flex h-16 items-center justify-center gap-1.5" aria-hidden="true">
      {bars.map((b, i) => {
        const h = level !== undefined ? 10 + Math.min(1, level * 1.6) * 50 * b : 36 * b;
        return (
          <motion.span
            key={i}
            className="w-2.5 rounded-full bg-periwinkle"
            style={{ height: reduce || level !== undefined ? h : undefined }}
            animate={
              !active || reduce || level !== undefined
                ? undefined
                : { height: [10, 46 * b, 14, 38 * b, 10] }
            }
            transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.08, ease: "easeInOut" }}
          />
        );
      })}
    </div>
  );
}

/** Shown under spoken text when the device has no Hindi voice. */
export function NoVoiceNote({ text }: { text: string }) {
  const { hindiVoice, prefs } = useApp();
  const { t } = useI18n();
  if (hindiVoice !== false || prefs.lang !== "hi") return null;
  return (
    <div className="rounded-card bg-soft p-4 text-ink" role="note">
      <p className="font-heading text-lg">{text}</p>
      <p className="mt-1 text-sm text-muted">{t("noHindiVoice")}</p>
    </div>
  );
}

/** Bouncing dots (thinking indicator). */
export function BouncingDots() {
  const reduce = useReducedMotion();
  return (
    <div className="flex gap-2" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="h-4 w-4 rounded-full bg-primary"
          animate={reduce ? undefined : { y: [0, -12, 0] }}
          transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15 }}
        />
      ))}
    </div>
  );
}
