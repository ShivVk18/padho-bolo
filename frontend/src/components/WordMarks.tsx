import type { CSSProperties } from "react";
import type { WordResult, WordStatus } from "@contracts/types";
import tokens from "@contracts/design-tokens.json";
import { useI18n } from "@/i18n";

const STATUS_ORDER: WordStatus[] = ["correct", "wrong", "skipped", "check"];

function wordStyle(status: WordStatus): CSSProperties {
  const color = tokens.status[status].color;
  switch (status) {
    case "correct":
      return { color: "#15803D" };
    case "wrong":
      return { color: "#B91C1C", textDecorationLine: "underline", textDecorationStyle: "dotted", textDecorationColor: color, textDecorationThickness: "3px", textUnderlineOffset: "6px" };
    case "skipped":
      return { color: "#6B7280", textDecorationLine: "line-through", textDecorationColor: color, textDecorationThickness: "2px" };
    case "check":
      return { color: "#B45309", textDecorationLine: "underline", textDecorationStyle: "wavy", textDecorationColor: color, textDecorationThickness: "2px", textUnderlineOffset: "6px" };
  }
}

export function StatusIcon({ status, label }: { status: WordStatus; label: string }) {
  return (
    <span
      role="img"
      aria-label={label}
      className="ml-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full align-super text-[12px] font-bold leading-none text-white"
      style={{ background: tokens.status[status].color }}
    >
      {tokens.status[status].icon}
    </span>
  );
}

/** The passage with each word marked by colour + icon + underline style. */
export function WordMarks({ words }: { words: WordResult[] }) {
  const { t } = useI18n();
  return (
    <p className="font-reading text-[26px] leading-[1.9] text-ink sm:text-[30px]" data-testid="word-marks">
      {words.map((w, i) => {
        const label = t(`status_${w.status}`);
        const heard = w.heard && w.status !== "correct" ? t("heardAs", { heard: w.heard }) : undefined;
        return (
          <span key={i} className="mr-[0.4em] inline-block whitespace-nowrap" data-status={w.status} title={heard}>
            <span style={wordStyle(w.status)}>{w.word}</span>
            <StatusIcon status={w.status} label={heard ? `${label} — ${heard}` : label} />
          </span>
        );
      })}
    </p>
  );
}

export function Legend() {
  const { t } = useI18n();
  return (
    <div className="mt-4 rounded-card bg-soft p-3">
      <p className="sr-only">{t("legendTitle")}</p>
      <ul className="grid grid-cols-2 gap-2 text-base" aria-label={t("legendTitle")}>
        {STATUS_ORDER.map((s) => (
          <li key={s} className="flex items-center gap-2" data-testid={`legend-${s}`}>
            <StatusIcon status={s} label={t(`status_${s}`)} />
            <span className="font-reading" style={wordStyle(s)}>
              {t(`status_${s}`)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
