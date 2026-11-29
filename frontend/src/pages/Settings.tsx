// /settings — reading language, app language, speech rate, server status, delete data (Agent 4).
import { Link, useNavigate } from "react-router-dom";
import { DeleteAllData, ServerStatusPanel } from "@/components/dashboard/ServerStatus";
import { LangToggle } from "@/components/LangToggle";
import { ReadingLangSwitch } from "@/components/ReadingLang";
import { useScreenMeta } from "@/components/shell/screenMeta";
import { NoVoiceNote, Pill } from "@/components/ui";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { useApp } from "@/state/context";

export default function Settings() {
  const { t } = useI18n();
  const { prefs, updatePrefs, demo, exitDemo, say, mode, child } = useApp();
  const navigate = useNavigate();
  const spoken = t("settingsSpeak");
  useScreenMeta({ title: t("settings"), speak: spoken });
  useSpeakOnEnter(spoken);

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 pb-28 pt-2" data-testid="settings-page">
      <h1 className="sr-only">{t("settings")}</h1>
      <NoVoiceNote text={spoken} />

      {child && (
        <section className="flex flex-col gap-3 rounded-card bg-card p-5 shadow-card">
          <h2 className="font-heading text-xl font-semibold">
            📖 {t("readingLanguage")} <span className="font-normal text-muted">· {child.name}</span>
          </h2>
          <ReadingLangSwitch className="bg-soft!" />
          <p className="text-sm text-muted">{t("readingLangHint")}</p>
        </section>
      )}

      <section className="flex flex-col gap-3 rounded-card bg-card p-5 shadow-card">
        <h2 className="font-heading text-xl font-semibold">🗣️ {t("language")}</h2>
        <LangToggle />
      </section>

      <section className="flex flex-col gap-3 rounded-card bg-card p-5 shadow-card">
        <label htmlFor="rate" className="font-heading text-xl font-semibold">
          🔊 {t("speechRate")} <span className="text-muted">({prefs.rate.toFixed(1)}×)</span>
        </label>
        <div className="flex items-center gap-3">
          <span aria-hidden="true">🐢</span>
          <input
            id="rate"
            type="range"
            min={0.6}
            max={1.2}
            step={0.1}
            value={prefs.rate}
            onChange={(e) => updatePrefs({ rate: Number(e.target.value) })}
            className="h-16 flex-1 accent-[#F59E0B]"
            aria-valuetext={`${prefs.rate.toFixed(1)}`}
          />
          <span aria-hidden="true">🐇</span>
        </div>
        <Pill tone="soft" onClick={() => void say(t("testVoiceText"))} icon={<span aria-hidden="true">🔊</span>}>
          {t("testVoice")}
        </Pill>
      </section>

      <ServerStatusPanel />

      <section className="flex flex-col gap-3 rounded-card bg-card p-5 shadow-card">
        <DeleteAllData onDeleted={() => navigate("/", { replace: true })} />
        <p className="text-sm text-muted">
          🔒 {t("privacyNote")} {mode === "browser" && `· 📱 ${t("savedOnPhone")}`}
        </p>
      </section>

      {demo && (
        <Pill
          tone="periwinkle"
          onClick={() => {
            exitDemo();
            navigate("/", { replace: true });
          }}
        >
          🎬 {t("exitDemo")}
        </Pill>
      )}

      <Link to="/about" className="flex min-h-16 items-center justify-center font-heading text-lg text-muted underline">
        ℹ️ {t("about")}
      </Link>
    </div>
  );
}
