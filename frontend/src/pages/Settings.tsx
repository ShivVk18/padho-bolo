import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LangToggle } from "@/components/LangToggle";
import { Layout } from "@/components/Layout";
import { ReadingLangSwitch } from "@/components/ReadingLang";
import { NoVoiceNote, Pill, SpeakerButton } from "@/components/ui";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { useApp } from "@/state/context";

export default function Settings() {
  const { t } = useI18n();
  const { prefs, updatePrefs, deleteAll, demo, exitDemo, say, mode, child } = useApp();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const spoken = t("settingsSpeak");
  useSpeakOnEnter(spoken);

  return (
    <Layout hideSettings>
      <div className="flex flex-1 flex-col gap-5">
        <div className="flex items-center gap-3">
          <h1 className="flex-1 font-heading text-3xl font-bold">{t("settings")}</h1>
          <SpeakerButton text={spoken} />
        </div>
        <NoVoiceNote text={spoken} />

        {child && (
          <section className="flex flex-col gap-3 rounded-card bg-card p-5 shadow-card">
            <h2 className="font-heading text-xl font-semibold">
              {t("readingLanguage")} <span className="font-normal text-muted">· {child.name}</span>
            </h2>
            <ReadingLangSwitch className="!bg-soft" />
            <p className="text-sm text-muted">{t("readingLangHint")}</p>
          </section>
        )}

        <section className="flex flex-col gap-3 rounded-card bg-card p-5 shadow-card">
          <h2 className="font-heading text-xl font-semibold">{t("language")}</h2>
          <LangToggle />
        </section>

        <section className="flex flex-col gap-3 rounded-card bg-card p-5 shadow-card">
          <label htmlFor="rate" className="font-heading text-xl font-semibold">
            {t("speechRate")} <span className="text-muted">({prefs.rate.toFixed(1)}×)</span>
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

        <section className="flex flex-col gap-3 rounded-card bg-card p-5 shadow-card">
          {!confirming ? (
            <Pill
              tone="danger"
              icon={<span aria-hidden="true">🗑</span>}
              onClick={() => {
                setConfirming(true);
                void say(t("deleteConfirm"));
              }}
            >
              {t("deleteAll")}
            </Pill>
          ) : (
            <div role="alertdialog" aria-label={t("deleteConfirm")} className="flex flex-col gap-3">
              <p className="font-heading text-lg">{t("deleteConfirm")}</p>
              <div className="flex gap-3">
                <Pill tone="soft" className="flex-1" onClick={() => setConfirming(false)}>
                  {t("deleteNo")}
                </Pill>
                <Pill
                  tone="danger"
                  className="flex-1"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    await deleteAll();
                    setBusy(false);
                    void say(t("deleted"));
                    navigate("/consent", { replace: true });
                  }}
                >
                  {t("deleteYes")}
                </Pill>
              </div>
            </div>
          )}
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
        <button type="button" onClick={() => navigate(-1)} className="min-h-16 self-start rounded-full px-5 font-heading text-lg text-muted hover:bg-card">
          <span aria-hidden="true">←</span> {t("back")}
        </button>
      </div>
    </Layout>
  );
}
