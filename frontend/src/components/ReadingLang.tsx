import { useState } from "react";
import type { ReadingLanguage } from "@contracts/types";
import { useI18n } from "@/i18n";
import { readingLangOf } from "@/lib/service";
import { useApp } from "@/state/context";

const READING_LANGS: ReadingLanguage[] = ["hi", "en"];

const GLYPH: Record<ReadingLanguage, { char: string; bg: string; font: string }> = {
  hi: { char: "अ", bg: "#F59E0B", font: "font-reading" },
  en: { char: "A", bg: "#8E9BFF", font: "font-heading" },
};

/** Big letter tile that identifies a reading language without needing to read: अ = Hindi, A = English. */
export function LangGlyph({ lang, size = 56 }: { lang: ReadingLanguage; size?: number }) {
  const g = GLYPH[lang];
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-2xl font-bold text-ink ${g.font}`}
      style={{ width: size, height: size, background: g.bg, fontSize: size * 0.6, lineHeight: 1 }}
    >
      {g.char}
    </span>
  );
}

/** Setup step: two large illustrated cards, one tap chooses. */
export function ReadingLangCards({
  value,
  onChoose,
  disabled,
}: {
  value: ReadingLanguage | null;
  onChoose: (l: ReadingLanguage) => void;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div role="radiogroup" aria-label={t("readingLanguage")} className="grid grid-cols-1 gap-4">
      {READING_LANGS.map((l) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={value === l}
          disabled={disabled}
          onClick={() => onChoose(l)}
          className={`flex min-h-28 items-center gap-5 rounded-card bg-card px-6 py-4 text-left shadow-card transition active:scale-[0.98] ${
            value === l ? "ring-4 ring-primary" : ""
          }`}
        >
          <LangGlyph lang={l} size={72} />
          <span className="flex flex-col">
            <span className="font-heading text-3xl font-bold">{t(`readLangName_${l}`)}</span>
            <span className={`text-lg text-muted ${l === "hi" ? "font-reading" : "font-heading"}`}>{t(`readLangSub_${l}`)}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

/** Segmented switch (Home + Settings): changes the selected child's reading language and says so aloud. */
export function ReadingLangSwitch({ className = "" }: { className?: string }) {
  const { t } = useI18n();
  const { child, setReadingLanguage, say } = useApp();
  const [busy, setBusy] = useState(false);
  if (!child) return null;
  const current = readingLangOf(child);

  const choose = async (l: ReadingLanguage) => {
    if (l === current || busy) return;
    setBusy(true);
    try {
      await setReadingLanguage(l);
      void say(t("switchedTo", { lang: t(`readLangName_${l}`) }));
    } catch {
      void say(t("errorGeneric"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="radiogroup"
      aria-label={t("readingLanguage")}
      aria-busy={busy}
      className={`grid grid-cols-2 gap-1 rounded-full bg-card p-1.5 shadow-card ${className}`}
    >
      {READING_LANGS.map((l) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={current === l}
          disabled={busy}
          onClick={() => void choose(l)}
          className={`flex min-h-16 items-center justify-center gap-2 rounded-full px-3 font-heading text-xl font-semibold transition ${
            current === l ? "bg-soft text-ink ring-2 ring-primary" : "text-muted hover:bg-soft"
          }`}
        >
          <LangGlyph lang={l} size={40} />
          {t(`readLangName_${l}`)}
        </button>
      ))}
    </div>
  );
}
