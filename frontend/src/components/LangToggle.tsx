import { useI18n, type Lang } from "@/i18n";

const OPTIONS: { lang: Lang; label: string }[] = [
  { lang: "hi", label: "हिंदी" },
  { lang: "en", label: "English" },
];

export function LangToggle() {
  const { lang, setLang, t } = useI18n();
  return (
    <div role="radiogroup" aria-label={t("language")} className="flex gap-2 self-end rounded-full bg-card p-1 shadow-card">
      {OPTIONS.map((o) => (
        <button
          key={o.lang}
          type="button"
          role="radio"
          aria-checked={lang === o.lang}
          onClick={() => setLang(o.lang)}
          className={`min-h-16 min-w-24 rounded-full px-5 font-heading text-lg font-semibold transition ${
            lang === o.lang ? "bg-periwinkle text-ink" : "text-muted hover:bg-soft"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
