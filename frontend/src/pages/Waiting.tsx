import { Owl } from "@/components/decor";
import { Layout } from "@/components/Layout";
import { BouncingDots, NoVoiceNote, Pill, SpeakerButton } from "@/components/ui";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { useApp } from "@/state/context";

/** Shown while the backend is up but Whisper is still loading. */
export default function Waiting() {
  const { t } = useI18n();
  const { chooseBrowserFallback } = useApp();
  const spoken = t("waitingSpeak");
  useSpeakOnEnter(spoken);
  return (
    <Layout hideSettings>
      <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
        <Owl mood="thinking" size={170} />
        <h1 className="font-heading text-3xl font-bold">{t("waitingTitle")}</h1>
        <p className="font-heading text-xl text-muted">{t("waitingBody")}</p>
        <BouncingDots />
        <NoVoiceNote text={spoken} />
        <div className="flex w-full items-center gap-3">
          <SpeakerButton text={spoken} />
          <Pill tone="periwinkle" className="flex-1" onClick={chooseBrowserFallback}>
            📱 {t("useBrowser")}
          </Pill>
        </div>
      </div>
    </Layout>
  );
}

export function Splash() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-cream">
      <Owl mood="idle" size={140} />
    </div>
  );
}
