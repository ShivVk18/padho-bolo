import { useEffect, useMemo, useRef } from "react";
import type { LiveWordStatus, ReadingLanguage } from "@contracts/types";
import { useI18n } from "@/i18n";
import { displayChunks } from "@/lib/live/highlight";

/** Gentle live styles: final colours come on the result screen. */
function chunkClass(status: LiveWordStatus | undefined, current: boolean): string {
  const base = "mr-[0.35em] inline-block rounded-lg px-1 transition-colors duration-300 motion-reduce:transition-none";
  if (current) return `${base} bg-sunshine/70 shadow-[0_0_0_4px_rgba(250,213,101,0.45)]`;
  if (status === "correct") return `${base} bg-band-green text-[#166534]`;
  if (status === "wrong")
    return `${base} underline decoration-[#F87171]/70 decoration-dotted decoration-2 underline-offset-[6px]`;
  return base;
}

/**
 * The passage with live highlighting: current word = soft yellow glow, read words = light green,
 * words that sounded different = faint dotted red underline. Keeps the current word in view.
 */
export function LivePassage({
  text,
  language,
  statuses,
  current,
  active,
}: {
  text: string;
  language: ReadingLanguage;
  statuses: LiveWordStatus[];
  current: number;
  /** highlight the current word (recording) */
  active: boolean;
}) {
  const { t } = useI18n();
  const chunks = useMemo(() => displayChunks(text), [text]);
  const currentRef = useRef<HTMLSpanElement | null>(null);
  const currentChunk = active ? chunks.findIndex((c) => c.index >= current) : -1;

  useEffect(() => {
    const el = currentRef.current;
    if (!el || typeof el.scrollIntoView !== "function") return;
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
  }, [currentChunk]);

  const fontClass =
    language === "en"
      ? "font-heading text-[28px] font-medium leading-[1.8] tracking-[0.01em] sm:text-[30px] lg:text-[36px]"
      : "font-reading text-[28px] leading-[2] sm:text-[30px] lg:text-[36px] lg:leading-[1.9]";

  return (
    <p className={`${fontClass} text-ink`} lang={language} data-testid="live-passage">
      {chunks.map((c, i) => {
        const status = c.index >= 0 ? statuses[c.index] : undefined;
        const isCurrent = i === currentChunk;
        const label = isCurrent
          ? t("live_currentWord")
          : status === "correct"
            ? t("live_readWord")
            : status === "wrong"
              ? t("live_checkWord")
              : undefined;
        return (
          <span
            key={i}
            ref={isCurrent ? currentRef : undefined}
            className={chunkClass(status, isCurrent)}
            data-index={c.index}
            data-status={isCurrent ? "current" : (status ?? "pending")}
            aria-current={isCurrent ? "true" : undefined}
            title={label}
          >
            {c.text}
          </span>
        );
      })}
    </p>
  );
}
