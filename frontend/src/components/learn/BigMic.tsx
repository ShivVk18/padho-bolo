import { motion, useReducedMotion } from "framer-motion";
import { MicIcon } from "@/components/ui";

/** The big pulsing orange mic button (Home "read" and Practice "say it"). */
export function BigMicButton({
  onClick,
  label,
  disabled = false,
  pulse = true,
}: {
  onClick: () => void;
  label: string;
  disabled?: boolean;
  pulse?: boolean;
}) {
  const reduce = useReducedMotion();
  return (
    <div className="relative flex h-[168px] w-[168px] items-center justify-center">
      {!reduce && pulse && !disabled && (
        <motion.span
          aria-hidden="true"
          className="absolute h-[120px] w-[120px] rounded-full bg-primary/40"
          animate={{ scale: [1, 1.38], opacity: [0.6, 0] }}
          transition={{ duration: 2, repeat: Infinity, ease: "easeOut" }}
        />
      )}
      <span aria-hidden="true" className="absolute h-[144px] w-[144px] rounded-full bg-primary/15" />
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        disabled={disabled}
        className="relative flex h-[120px] w-[120px] items-center justify-center rounded-full bg-primary text-on-primary shadow-[0_12px_28px_rgba(245,158,11,0.45)] transition hover:bg-primary-hover active:scale-95 disabled:opacity-60"
      >
        <MicIcon size={56} />
      </button>
    </div>
  );
}

/** Progress dots: one per word (green = said right, soft pink = moved on, outlined = current). */
export function ProgressDots({ outcomes, index, label }: { outcomes: ("correct" | "missed" | null)[]; index: number; label: string }) {
  return (
    <div role="img" aria-label={label} className="flex items-center justify-center gap-2.5" data-testid="progress-dots">
      {outcomes.map((o, i) => (
        <span
          key={i}
          data-dot={o ?? (i === index ? "current" : "todo")}
          className={[
            "inline-block h-4 w-4 rounded-full transition",
            o === "correct" && "bg-correct",
            o === "missed" && "bg-pink",
            !o && i === index && "h-5 w-5 bg-primary ring-4 ring-sunshine/60",
            !o && i !== index && "bg-soft ring-2 ring-muted/30",
          ]
            .filter(Boolean)
            .join(" ")}
        />
      ))}
    </div>
  );
}
