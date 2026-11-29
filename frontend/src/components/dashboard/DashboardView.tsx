// Presentational parent dashboard (data in, UI out). Used by pages/Dashboard.tsx; tested directly.
import { Link } from "react-router-dom";
import type { DashboardData, ReadingLanguage } from "@contracts/types";
import { Avatar } from "@/components/avatars/Avatar";
import { Owl, WavyUnderline } from "@/components/decor";
import { LevelPath } from "@/components/learn/LevelPath";
import { NoVoiceNote, OwlSays, Pill } from "@/components/ui";
import { useI18n } from "@/i18n";
import { useApp } from "@/state/context";
import { AccuracyChart, ActivityCalendar, CwpmChart, ErrorMixChart } from "./Charts";
import { HEALTH_BG, HEALTH_OWL } from "./format";
import { HealthRing } from "./HealthRing";
import { DifficultWords, KpiGrid, NextSteps, RecentAttempts } from "./Parts";

export function DashboardHeader({ data }: { data: DashboardData }) {
  const { t, lang } = useI18n();
  const { say } = useApp();
  const { child, reading_health: rh } = data;
  const summary = lang === "hi" ? rh.summary_hi : rh.summary_en;
  return (
    <section
      className="flex flex-col gap-4 rounded-card p-5 shadow-card md:col-span-2"
      style={{ background: HEALTH_BG[rh.status] }}
      data-testid="dashboard-header"
    >
      <div className="flex items-center gap-3">
        <Avatar id={child.avatar} size={72} />
        <div className="min-w-0 flex-1">
          <h1 className="font-heading text-3xl font-bold leading-tight">
            <WavyUnderline>{child.name}</WavyUnderline>
          </h1>
          <p className="text-muted">
            {t("gradeLabel", { n: child.grade })} · {t("dash_level", { n: child.level })}
          </p>
        </div>
      </div>
      <LevelPath level={child.level} progress={child.progress_to_next} compact />
      <div className="flex flex-wrap items-center justify-center gap-4">
        <HealthRing score={rh.score} status={rh.status} />
        <Owl mood={HEALTH_OWL[rh.status]} size={110} />
      </div>
      <p className="text-center font-heading text-xl leading-snug" data-testid="health-summary">
        {summary}
      </p>
      <Pill className="w-full" icon={<span aria-hidden="true">🔊</span>} onClick={() => void say(summary)}>
        {t("dash_listen_summary")}
      </Pill>
      <NoVoiceNote text={summary} />
    </section>
  );
}

export function DashboardEmpty({ name, onStart, busy }: { name: string; onStart: () => void; busy?: boolean }) {
  const { t } = useI18n();
  return (
    <section className="flex flex-col items-center gap-5 rounded-card bg-card p-6 text-center shadow-card" data-testid="dashboard-empty">
      <OwlSays mood="happy" size={130}>
        {t("dash_empty_speak", { name })}
      </OwlSays>
      <h2 className="font-heading text-2xl font-bold">{t("dash_empty_title")}</h2>
      <Pill className="w-full py-4 text-2xl" disabled={busy} onClick={onStart} icon={<span aria-hidden="true">📖</span>}>
        {t("dash_empty_cta")}
      </Pill>
    </section>
  );
}

export function DashboardView({
  data,
  language,
  onStart,
  starting,
}: {
  data: DashboardData;
  language: ReadingLanguage;
  onStart: () => void;
  starting?: boolean;
}) {
  const { t, lang } = useI18n();
  if (data.kpis.total_attempts === 0) {
    return (
      <div className="flex flex-col gap-4">
        <DashboardHeader data={data} />
        <DashboardEmpty name={data.child.name} onStart={onStart} busy={starting} />
      </div>
    );
  }
  const steps = lang === "hi" ? data.next_steps_hi : data.next_steps_en;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2" data-testid="dashboard">
      <DashboardHeader data={data} />
      <div className="md:col-span-2">
        <KpiGrid data={data} />
      </div>
      <CwpmChart data={data} />
      <AccuracyChart data={data} />
      <ErrorMixChart data={data} />
      <ActivityCalendar data={data} />
      <DifficultWords data={data} language={language} />
      <NextSteps steps={steps} />
      <div className="md:col-span-2">
        <RecentAttempts data={data} />
      </div>
      <p className="text-center text-sm text-muted md:col-span-2">
        🎯 {lang === "hi" ? data.benchmark.label_hi : data.benchmark.label_en} ·{" "}
        <Link to="/dashboard/all" className="inline-flex min-h-12 items-center underline">
          {t("dash_all_link")}
        </Link>
      </p>
    </div>
  );
}
