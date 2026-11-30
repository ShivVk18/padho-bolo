// /dashboard/all — all-children overview for tutors / volunteers (Agent 4).
import { useMemo } from "react";
import { useNavigate } from "@/lib/router";
import { useScreenMeta } from "@/components/app/shell/screenMeta";
import { demoOverview } from "@/components/dashboard/demoData";
import { OverviewList } from "@/components/dashboard/OverviewList";
import { ListenButton, PageContainer, PageHeader } from "@/components/page";
import { DashboardSkeleton } from "@/components/dashboard/Parts";
import { dashboardSource } from "@/components/dashboard/useDashboardSource";
import { OwlSays } from "@/components/ui";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { ErrorState } from "@/components/app/shell/QueryState";
import { useOverview } from "@/lib/queries";
import { readingLangOf } from "@/lib/service";
import { useApp } from "@/state/context";

export default function DashboardAll() {
  const app = useApp();
  const { t } = useI18n();
  const navigate = useNavigate();
  const source = dashboardSource(app);
  const q = useOverview();
  const demo = useMemo(() => (source === "demo" ? demoOverview(readingLangOf(app.child)) : null), [source, app.child]);
  const rows = demo?.children ?? (source === "server" ? q.data?.children : undefined);

  const spoken = source === "offline" ? t("dash_all_offline") : q.isError ? "" : t("dash_all_speak");
  useScreenMeta({ title: t("dash_all_title"), speak: spoken || t("dash_error") });
  useSpeakOnEnter(spoken);

  return (
    <PageContainer data-testid="dashboard-all-page">
      <PageHeader title={t("dash_all_title")} subtitle={t("web_all_sub")} actions={spoken ? <ListenButton text={spoken} /> : undefined} />
      {source === "offline" && (
        <OwlSays mood="thinking" size={110}>
          {t("dash_all_offline")}
        </OwlSays>
      )}
      {source === "server" && q.isPending && <DashboardSkeleton />}
      {source === "server" && q.isError && !q.data && (
        <ErrorState error={q.error} message={t("dash_error")} onRetry={() => void q.refetch()} />
      )}
      {rows && (
        <OverviewList
          rows={rows}
          onOpen={(c) => {
            if (source !== "demo") app.selectChild(c.id);
            navigate("/dashboard");
          }}
        />
      )}
    </PageContainer>
  );
}
