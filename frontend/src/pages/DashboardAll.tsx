// /dashboard/all — all-children overview for tutors / volunteers (Agent 4).
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useScreenMeta } from "@/components/shell/screenMeta";
import { demoOverview } from "@/components/dashboard/demoData";
import { OverviewList } from "@/components/dashboard/OverviewList";
import { DashboardSkeleton } from "@/components/dashboard/Parts";
import { dashboardSource, type AppExtras } from "@/components/dashboard/useDashboardSource";
import { OwlSays, Pill } from "@/components/ui";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { api } from "@/lib/api";
import { qk } from "@/lib/queryKeys";
import { readingLangOf } from "@/lib/service";
import { useApp, type AppState } from "@/state/context";

export default function DashboardAll() {
  const app = useApp() as AppState & AppExtras;
  const { t } = useI18n();
  const navigate = useNavigate();
  const source = dashboardSource(app);
  const q = useQuery({ queryKey: qk.overview, queryFn: api.overview, enabled: source === "server", retry: 1 });
  const demo = useMemo(() => (source === "demo" ? demoOverview(readingLangOf(app.child)) : null), [source, app.child]);
  const rows = demo?.children ?? (source === "server" ? q.data?.children : undefined);

  const spoken = source === "offline" ? t("dash_all_offline") : q.isError ? t("dash_error") : t("dash_all_speak");
  useScreenMeta({ title: t("dash_all_title"), speak: spoken });
  useSpeakOnEnter(spoken);

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pb-28 pt-2 lg:max-w-5xl" data-testid="dashboard-all-page">
      <h1 className="sr-only">{t("dash_all_title")}</h1>
      {source === "offline" && (
        <OwlSays mood="thinking" size={110}>
          {t("dash_all_offline")}
        </OwlSays>
      )}
      {source === "server" && q.isLoading && <DashboardSkeleton />}
      {source === "server" && q.isError && !q.data && (
        <section className="flex flex-col gap-4 rounded-card bg-card p-5 shadow-card" role="alert">
          <OwlSays mood="thinking" size={110}>
            {t("dash_error")}
          </OwlSays>
          <Pill onClick={() => void q.refetch()} icon={<span aria-hidden="true">🔄</span>}>
            {t("dash_retry")}
          </Pill>
        </section>
      )}
      {rows && (
        <OverviewList
          rows={rows}
          onOpen={(c) => {
            if (source !== "demo") app.selectChild?.(c.id);
            navigate("/dashboard");
          }}
        />
      )}
    </div>
  );
}
