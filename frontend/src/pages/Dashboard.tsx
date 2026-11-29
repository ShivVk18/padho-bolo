// /dashboard — the selected child's progress dashboard (Agent 4). Voice-first, mobile-first.
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useScreenMeta } from "@/components/shell/screenMeta";
import { DashboardView } from "@/components/dashboard/DashboardView";
import { demoDashboard } from "@/components/dashboard/demoData";
import { DashboardSkeleton } from "@/components/dashboard/Parts";
import { usePullToRefresh } from "@/components/dashboard/usePullToRefresh";
import { dashboardSource } from "@/components/dashboard/useDashboardSource";
import { NoVoiceNote, OwlSays, Pill } from "@/components/ui";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { api } from "@/lib/api";
import { qk } from "@/lib/queryKeys";
import { readingLangOf } from "@/lib/service";
import { useApp } from "@/state/context";

export default function Dashboard() {
  const app = useApp();
  const { child, backend } = app;
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const source = dashboardSource(app);
  const language = readingLangOf(child);
  const [starting, setStarting] = useState(false);

  const q = useQuery({
    queryKey: child ? qk.dashboard(child.id, language) : ["dashboard", "none"],
    queryFn: () => api.dashboard(child!.id, language),
    enabled: !!child && source === "server",
    retry: 1,
  });
  const demo = useMemo(() => (source === "demo" ? demoDashboard(language, child?.name) : null), [source, language, child?.name]);
  const data = demo ?? (source === "server" ? q.data : undefined);

  const name = child?.name ?? "";
  let spoken = "";
  if (source === "offline") spoken = t("dash_offline");
  else if (data) {
    spoken =
      data.kpis.total_attempts === 0
        ? t("dash_empty_speak", { name: data.child.name })
        : lang === "hi"
          ? data.reading_health.summary_hi
          : data.reading_health.summary_en;
  } else if (q.isError) spoken = t("dash_error");

  useScreenMeta({ title: t("dash_title", { name }), speak: spoken || undefined });
  useSpeakOnEnter(spoken);

  const { pull, armed } = usePullToRefresh(() => void q.refetch(), source === "server" && !!child);

  const startStory = async () => {
    if (!child) return;
    setStarting(true);
    try {
      const p = await backend.nextPassage(child);
      navigate(`/read/${p.id}`);
    } catch {
      setStarting(false);
      void app.say(t("dash_error"));
    }
  };

  if (!child) return null;

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pb-28 pt-2 lg:max-w-5xl" data-testid="dashboard-page">
      {(pull > 0 || (q.isFetching && !q.isLoading)) && (
        <p
          className="text-center font-heading text-muted"
          role="status"
          style={{ height: pull > 0 ? 24 + pull * 24 : undefined }}
        >
          {armed || q.isFetching ? `🔄 ${q.isFetching ? t("dash_refreshing") : t("dash_pull")}` : "⬇️"}
        </p>
      )}

      {source === "demo" && (
        <p className="rounded-full bg-[#EEF0FF] px-4 py-2 text-center font-heading text-sm" role="note">
          🎬 {t("dash_demo_note")}
        </p>
      )}

      {source === "offline" && (
        <section className="flex flex-col gap-4 rounded-card bg-card p-5 shadow-card" data-testid="dashboard-offline">
          <OwlSays mood="thinking" size={110}>
            {t("dash_offline")}
          </OwlSays>
          <NoVoiceNote text={t("dash_offline")} />
          <Pill disabled={starting} onClick={() => void startStory()} icon={<span aria-hidden="true">📖</span>}>
            {t("dash_go_read")}
          </Pill>
        </section>
      )}

      {source === "server" && q.isLoading && <DashboardSkeleton />}

      {source === "server" && q.isError && !q.data && (
        <section className="flex flex-col gap-4 rounded-card bg-card p-5 shadow-card" role="alert" data-testid="dashboard-error">
          <OwlSays mood="thinking" size={110}>
            {t("dash_error")}
          </OwlSays>
          <NoVoiceNote text={t("dash_error")} />
          <Pill
            onClick={() => {
              void app.say(t("dash_retry"));
              void q.refetch();
            }}
            icon={<span aria-hidden="true">🔄</span>}
          >
            {t("dash_retry")}
          </Pill>
        </section>
      )}

      {data && <DashboardView data={data} language={language} onStart={() => void startStory()} starting={starting} />}
    </div>
  );
}
