import { useNavigate } from "react-router-dom";
import { Layout } from "@/components/Layout";
import { NoVoiceNote, OwlSays, Pill, SpeakerButton } from "@/components/ui";
import { LangToggle } from "@/components/LangToggle";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { useApp } from "@/state/context";

export default function Consent() {
  const { t } = useI18n();
  const { updatePrefs, child } = useApp();
  const navigate = useNavigate();
  const spoken = t("consentSpeak");
  useSpeakOnEnter(spoken);

  return (
    <Layout hideSettings>
      <div className="flex flex-1 flex-col gap-6 pt-2">
        <LangToggle />
        <OwlSays mood="happy" size={130}>
          {t("consentTitle")}
        </OwlSays>
        <div className="rounded-card bg-card p-5 shadow-card">
          <p className="font-heading text-xl leading-relaxed">{t("consentBody")}</p>
          <p className="mt-3 flex items-center gap-2 text-muted">
            <span aria-hidden="true">🔒</span>
            {t("privacyNote")}
          </p>
        </div>
        <NoVoiceNote text={spoken} />
        <div className="mt-auto flex items-center gap-3">
          <SpeakerButton text={spoken} />
          <Pill
            tone="green"
            className="flex-1"
            icon={<span aria-hidden="true">✓</span>}
            onClick={() => {
              updatePrefs({ consent: true });
              navigate(child ? "/" : "/setup", { replace: true });
            }}
          >
            {t("consentAgree")}
          </Pill>
        </div>
      </div>
    </Layout>
  );
}
