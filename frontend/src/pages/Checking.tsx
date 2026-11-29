// /checking/:sessionId — waits for the pending session from Read (lib/sessions.ts), then
// caches the result and replaces itself with /result/:attemptId (Agent 2).
import { useEffect, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Owl } from "@/components/decor";
import { Layout } from "@/components/Layout";
import { useScreenMeta } from "@/components/shell/screenMeta";
import { BouncingDots, NoVoiceNote, Pill } from "@/components/ui";
import { ListenButton } from "@/components/page";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { errorText } from "@/lib/live/format";
import { invalidateAfterAttempt, qk } from "@/lib/queryKeys";
import { clearSession, getSession, retrySession, type PendingSession } from "@/lib/sessions";
import { useApp } from "@/state/context";

const SLOW_MS = 20000;

export default function Checking() {
  const { sessionId = "" } = useParams();
  const { t, lang } = useI18n();
  const { say } = useApp();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [session, setSession] = useState<PendingSession | undefined>(() => getSession(sessionId));
  const [error, setError] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);

  const spoken = t("checkingSpeak");
  useScreenMeta({ title: t("live_checkingTitle"), speak: error ?? spoken });
  useSpeakOnEnter(spoken, !!session);

  useEffect(() => {
    if (!session) return;
    let alive = true;
    const slowTimer = setTimeout(() => alive && setSlow(true), SLOW_MS);
    session.promise
      .then(({ routeId, result }) => {
        if (!alive) return;
        queryClient.setQueryData(qk.attempt(routeId), result);
        invalidateAfterAttempt(queryClient, session.childId);
        clearSession(session.id);
        navigate(`/result/${routeId}`, { replace: true });
      })
      .catch((e: unknown) => {
        if (!alive) return;
        const msg = errorText(e, lang, t("errorGeneric"));
        setError(msg);
        void say(msg);
      })
      .finally(() => clearTimeout(slowTimer));
    return () => {
      alive = false;
      clearTimeout(slowTimer);
    };
  }, [session, queryClient, navigate, lang, t, say]);

  // Refresh (or a stale link): nothing pending in memory → home.
  if (!session) return <Navigate to="/home" replace />;

  const retry = () => {
    setError(null);
    setSlow(false);
    const next = retrySession(session.id);
    if (next) {
      setSession(next);
      return;
    }
    clearSession(session.id);
    navigate(`/read/${session.passageId}`, { replace: true });
  };

  return (
    <Layout>
      <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
        <Owl mood={error ? "idle" : "thinking"} size={180} />
        {error ? (
          <>
            <div role="alert" className="flex items-center gap-3 rounded-card bg-card p-5 shadow-card">
              <p className="flex-1 font-heading text-xl">{error}</p>
              <ListenButton text={error} />
            </div>
            <Pill className="w-full" onClick={retry}>
              {session.retry ? t("tryAgainTitle") : t("live_readAgain")}
            </Pill>
            <Pill tone="soft" className="w-full" onClick={() => navigate("/home", { replace: true })}>
              {t("live_goHome")}
            </Pill>
          </>
        ) : (
          <>
            <h1 className="font-heading text-3xl font-bold" aria-live="polite">
              {t("checking")}
            </h1>
            <BouncingDots />
            {slow && <p className="font-heading text-lg text-muted">{t("live_checkingLong")}</p>}
            <NoVoiceNote text={spoken} />
          </>
        )}
      </div>
    </Layout>
  );
}
