import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Owl } from "@/components/decor";
import { Layout } from "@/components/Layout";
import { BouncingDots, NoVoiceNote, Pill, SpeakerButton } from "@/components/ui";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { ApiClientError } from "@/lib/api";
import { useApp } from "@/state/context";

export default function Checking() {
  const { t, lang } = useI18n();
  const { assessing, setResult, say } = useApp();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const spoken = t("checkingSpeak");
  useSpeakOnEnter(spoken);

  useEffect(() => {
    if (!assessing) return;
    let alive = true;
    assessing
      .then((r) => {
        if (!alive) return;
        setResult(r);
        navigate("/result", { replace: true });
      })
      .catch((e: unknown) => {
        if (!alive) return;
        const msg =
          e instanceof ApiClientError && !e.isNetwork
            ? (lang === "hi" ? e.message_hi : e.message_en) || t("errorGeneric")
            : t("errorGeneric");
        setError(msg);
        void say(msg);
      });
    return () => {
      alive = false;
    };
  }, [assessing, setResult, navigate, lang, t, say]);

  if (!assessing) return <Navigate to="/" replace />;

  return (
    <Layout>
      <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
        <Owl mood={error ? "idle" : "thinking"} size={180} />
        {error ? (
          <>
            <div role="alert" className="flex items-center gap-3 rounded-card bg-card p-5 shadow-card">
              <p className="flex-1 font-heading text-xl">{error}</p>
              <SpeakerButton text={error} />
            </div>
            <Pill className="w-full" onClick={() => navigate("/read", { replace: true, state: { keep: true } })}>
              {t("tryAgainTitle")}
            </Pill>
          </>
        ) : (
          <>
            <h1 className="font-heading text-3xl font-bold" aria-live="polite">
              {t("checking")}
            </h1>
            <BouncingDots />
            <NoVoiceNote text={spoken} />
          </>
        )}
      </div>
    </Layout>
  );
}
