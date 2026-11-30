import { Navigate, useNavigate } from "react-router-dom";
import { Owl } from "@/components/decor";
import { LangToggle } from "@/components/LangToggle";
import { useScreenMeta } from "@/components/shell/screenMeta";
import { NoVoiceNote, Pill } from "@/components/ui";
import { ListenButton } from "@/components/page";
import { useLongPress } from "@/hooks/useLongPress";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { useApp } from "@/state/context";
import { Icon } from "@/components/Icon";

/** /welcome — consent, first run only. Long-press the owl to start the demo. */
export default function Welcome() {
  const { t } = useI18n();
  const { updatePrefs, prefs, demo, enterDemo } = useApp();
  const navigate = useNavigate();
  const spoken = t("consentSpeak");
  useSpeakOnEnter(spoken);
  useScreenMeta({ title: t("nav_title_welcome"), speak: spoken });
  const lp = useLongPress(() => {
    if (!demo) enterDemo();
  }, 800);

  if (prefs.consent || demo) return <Navigate to="/start" replace />;

  return (
    <div className="flex flex-1 flex-col gap-6 pt-2" data-testid="welcome">
      <LangToggle />
      <div className="flex items-end gap-2">
        <div
          className="shrink-0 select-none"
          style={{ WebkitTouchCallout: "none" }}
          onPointerDown={lp.onPointerDown}
          onPointerUp={lp.onPointerUp}
          onPointerLeave={lp.onPointerLeave}
          onPointerCancel={lp.onPointerCancel}
          onContextMenu={lp.onContextMenu}
        >
          <Owl mood="happy" size={130} />
        </div>
        <h1 className="relative mb-6 rounded-card rounded-bl-md bg-card px-4 py-3 font-heading text-lg leading-snug text-ink shadow-card">
          {t("consentTitle")}
        </h1>
      </div>
      <div className="rounded-card bg-card p-5 shadow-card">
        <p className="font-heading text-xl leading-relaxed">{t("consentBody")}</p>
        <p className="mt-3 flex items-center gap-2 text-muted">
          <span aria-hidden="true"><Icon name="lock" /></span>
          {t("privacyNote")}
        </p>
      </div>
      <NoVoiceNote text={spoken} />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <ListenButton text={spoken} />
        <Pill
          tone="green"
          className="flex-1"
          icon={<span aria-hidden="true"><Icon name="check" /></span>}
          onClick={() => {
            updatePrefs({ consent: true });
            navigate("/start", { replace: true });
          }}
        >
          {t("consentAgree")}
        </Pill>
      </div>
    </div>
  );
}
