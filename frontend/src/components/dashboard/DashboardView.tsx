// Presentational parent dashboard (data in, UI out). Used by pages/Dashboard.tsx; tested directly.
import { Link } from "react-router-dom";
import type { DashboardData, ReadingLanguage } from "@contracts/types";
import { Avatar } from "@/components/avatars/Avatar";
import { Owl } from "@/components/decor";
import { ListenButton, PageHeader } from "@/components/page";
import { LevelPath } from "@/components/learn/LevelPath";
import { NoVoiceNote, OwlSays, Pill } from "@/components/ui";
import { useI18n } from "@/i18n";
import { AccuracyChart } from "./Charts";
import { CalendarCard, ErrorDonut, RecentCard, SpeedCard, SummaryCard } from "./Bento";
import { HEALTH_BG, HEALTH_OWL } from "./format";
import { HealthRing } from "./HealthRing";
import { DifficultWords, KpiGrid, NextSteps } from "./Parts";
import { Icon } from "@/components/Icon";

/** Reading-health card: big ring + owl mood + spoken summary + level path. */
export function DashboardHeader({ data }: { data: DashboardData }) {
  const { lang } = useI18n();
  const { child, reading_health: rh } = data;
  const summary = lang === "hi" ? rh.summary_hi : rh.summary_en;
  return (
    <section
      className="flex flex-col gap-4 rounded-card p-5 shadow-card md:p-6 lg:col-span-4"
      style={{ background: HEALTH_BG[rh.status] }}
      data-testid="dashboard-header"
    >
      <div className="flex flex-wrap items-center justify-center gap-4">
        <HealthRing score={rh.score} status={rh.status} />
        <Owl mood={HEALTH_OWL[rh.status]} size={110} />
      </div>
      <p className="text-center font-heading text-xl leading-snug" data-testid="health-summary">
        {summary}
      </p>
      <NoVoiceNote text={summary} />
      <LevelPath level={child.level} progress={child.progress_to_next} compact />
    </section>
  );
}

export function DashboardEmpty({ name, onStart, busy }: { name: string; onStart: () => void; busy?: boolean }) {
  const { t } = useI18n();
  return (
    <section
      className="flex flex-col items-center gap-5 rounded-card bg-card p-6 text-center shadow-card lg:col-span-8"
      data-testid="dashboard-empty"
    >
      <OwlSays mood="happy" size={130}>
        {t("dash_empty_speak", { name })}
      </OwlSays>
      <h2 className="font-heading text-2xl font-bold">{t("dash_empty_title")}</h2>
      <Pill className="w-full py-4 text-2xl md:w-auto" disabled={busy} onClick={onStart} icon={<span aria-hidden="true"><Icon name="book" /></span>}>
        {t("dash_empty_cta")}
      </Pill>
    </section>
  );
}

/** Page header for the dashboard: avatar + name + class/level, "listen to summary", 7 / 30 day range. */
export function DashboardTitle({
  data,
  range,
  setRange,
}: {
  data: DashboardData;
  range: 7 | 30;
  setRange: (r: 7 | 30) => void;
}) {
  const { t, lang } = useI18n();
  const { child, reading_health: rh } = data;
  const summary = lang === "hi" ? rh.summary_hi : rh.summary_en;
  return (
    <PageHeader
      wavy
      title={child.name}
      subtitle={t("web_dash_sub", { g: child.grade, l: child.level })}
      leading={<Avatar id={child.avatar} size={72} />}
      actions={
        <>
          <ListenButton text={summary} variant="primary" label={t("dash_listen_summary")} />
          {data.kpis.total_attempts > 0 && (
            <div role="radiogroup" aria-label={t("web_range")} className="flex rounded-full bg-card p-1 shadow-card">
              {([7, 30] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={range === r}
                  onClick={() => setRange(r)}
                  className={`min-h-12 rounded-full px-4 font-heading text-lg font-semibold ${
                    range === r ? "bg-periwinkle text-ink" : "text-muted hover:bg-soft"
                  }`}
                >
                  {r === 7 ? t("web_range_7") : t("web_range_30")}
                </button>
              ))}
            </div>
          )}
        </>
      }
    />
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
      <div className="grid gap-5 lg:grid-cols-12 lg:gap-6">
        <div className="lg:col-span-4">
          <SummaryCard data={data} />
        </div>
        <DashboardEmpty name={data.child.name} onStart={onStart} busy={starting} />
      </div>
    );
  }
  const steps = lang === "hi" ? data.next_steps_hi : data.next_steps_en;
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6" data-testid="dashboard">
      <div className="min-w-0 lg:col-span-8">
        <SpeedCard data={data} />
      </div>
      <div className="min-w-0 lg:col-span-4">
        <CalendarCard data={data} />
      </div>
      <div className="min-w-0 lg:col-span-4">
        <SummaryCard data={data} />
      </div>
      <div className="min-w-0 lg:col-span-4">
        <ErrorDonut data={data} />
      </div>
      <div className="min-w-0 lg:col-span-4">
        <RecentCard data={data} />
      </div>
      <div className="min-w-0 lg:col-span-12">
        <KpiGrid data={data} />
      </div>
      <div className="min-w-0 lg:col-span-6">
        <DifficultWords data={data} language={language} />
      </div>
      <div className="min-w-0 lg:col-span-6">
        <NextSteps steps={steps} />
      </div>
      <div className="min-w-0 lg:col-span-12">
        <AccuracyChart data={data} />
      </div>
      <p className="text-center text-sm text-muted lg:col-span-12">
        <LevelPathInline level={data.child.level} progress={data.child.progress_to_next} /> ·{" "}
        <Link to="/dashboard/all" className="inline-flex min-h-12 items-center underline">
          {t("dash_all_link")}
        </Link>
      </p>
    </div>
  );
}

function LevelPathInline({ level, progress }: { level: number; progress: number }) {
  const { t } = useI18n();
  return (
    <span>
      <Icon name="star" /> {t("dash_level", { n: level })} · {Math.round(progress * 100)}%
    </span>
  );
}
