// Dashboard building blocks: KPI tiles, difficult-word chips, recent attempts, next steps, skeletons.
import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { DashboardData, ReadingLanguage } from "@contracts/types";
import { speaker } from "@/lib/tts";
import { useI18n } from "@/i18n";
import { useApp } from "@/state/context";
import { pct, shortDate } from "./format";
import { Icon } from "@/components/Icon";

function SmallSpeaker({ text, label }: { text: string; label: string }) {
  const { say } = useApp();
  return (
    <button
      type="button"
      onClick={() => void say(text)}
      aria-label={label}
      title={label}
      className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-soft text-xl text-ink transition active:scale-95"
    >
      <span aria-hidden="true"><Icon name="speaker" /></span>
    </button>
  );
}

export function KpiTile({
  icon,
  value,
  label,
  say,
  testId,
  accent,
}: {
  icon: ReactNode;
  value: ReactNode;
  label: string;
  say: string;
  testId: string;
  accent?: string;
}) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-1 rounded-card bg-card p-5 shadow-card md:p-6" data-testid={testId}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-3xl leading-none" aria-hidden="true">
          {icon}
        </span>
        <SmallSpeaker text={say} label={t("dash_listen", { label })} />
      </div>
      <p className="font-heading text-4xl font-bold leading-tight" style={accent ? { color: accent } : undefined}>
        {value}
      </p>
      <p className="text-sm leading-tight text-muted">{label}</p>
    </div>
  );
}

export function KpiGrid({ data }: { data: DashboardData }) {
  const { t } = useI18n();
  const k = data.kpis;
  const none = t("dash_kpi_none_say");
  const change = k.change_vs_prev_7d;
  const changeView =
    change === null ? (
      "—"
    ) : (
      <span data-trend={change > 0 ? "up" : change < 0 ? "down" : "steady"}>
        <span aria-hidden="true">{change > 0 ? "▲" : change < 0 ? "▼" : "▶"}</span> {change > 0 ? `+${change}` : change}
      </span>
    );
  const changeSay =
    change === null
      ? t("dash_kpi_change_none")
      : change > 0
        ? t("dash_kpi_change_up", { n: change })
        : change < 0
          ? t("dash_kpi_change_down", { n: -change })
          : t("dash_kpi_change_same");
  const acc = pct(k.accuracy_7d);
  return (
    <section className="grid h-full grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 lg:gap-4" aria-label={t("dash_health")}>
      <KpiTile
        testId="kpi-latest"
        icon={<Icon name="zap" />}
        value={k.latest_cwpm ?? "—"}
        label={`${t("dash_kpi_latest")} (${t("dash_wpm_unit")})`}
        say={k.latest_cwpm === null ? none : t("dash_kpi_latest_say", { n: k.latest_cwpm })}
      />
      <KpiTile
        testId="kpi-change"
        icon={<Icon name="trend" />}
        value={changeView}
        label={t("dash_kpi_change")}
        say={changeSay}
        accent={change === null ? undefined : change > 0 ? "#15803D" : change < 0 ? "#B45309" : "#6B6880"}
      />
      <KpiTile
        testId="kpi-accuracy"
        icon={<Icon name="target" />}
        value={acc === null ? "—" : `${acc}%`}
        label={t("dash_kpi_accuracy")}
        say={acc === null ? none : t("dash_kpi_accuracy_say", { n: acc })}
      />
      <KpiTile
        testId="kpi-streak"
        icon={<Icon name="flame" />}
        value={k.streak_days}
        label={t("dash_kpi_streak")}
        say={t("dash_kpi_streak_say", { n: k.streak_days })}
      />
      <KpiTile
        testId="kpi-minutes"
        icon={<Icon name="timer" />}
        value={k.minutes_read_7d}
        label={t("dash_kpi_minutes")}
        say={t("dash_kpi_minutes_say", { n: k.minutes_read_7d })}
      />
      <KpiTile
        testId="kpi-mastered"
        icon={<Icon name="medal" />}
        value={k.words_mastered}
        label={t("dash_kpi_mastered")}
        say={t("dash_kpi_mastered_say", { n: k.words_mastered })}
      />
    </section>
  );
}

export function DifficultWords({ data, language }: { data: DashboardData; language: ReadingLanguage }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [picked, setPicked] = useState<string | null>(null);
  const words = data.difficult_words;
  return (
    <section className="flex flex-col gap-3 rounded-card bg-card p-5 shadow-card md:p-6" data-testid="difficult-words">
      <div>
        <h2 className="font-heading text-xl font-semibold">{t("dash_words_title")}</h2>
        {words.length > 0 && <p className="text-sm text-muted">{t("dash_words_hint")}</p>}
      </div>
      {words.length === 0 ? (
        <p className="font-heading text-lg"><Icon name="star" /> {t("dash_words_none")}</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {words.map((w) => (
            <li key={w.word}>
              <button
                type="button"
                aria-pressed={picked === w.word}
                onClick={() => {
                  setPicked(w.word);
                  void speaker.speak(w.word, language);
                }}
                className={`inline-flex min-h-12 items-center gap-2 rounded-full px-4 font-reading text-xl shadow-card transition active:scale-95 ${
                  picked === w.word ? "bg-sunshine" : w.mastered ? "bg-[#DCFCE7]" : "bg-soft"
                }`}
              >
                <span aria-hidden="true"><Icon name="speaker" /></span>
                <span>{w.word}</span>
                <span className="font-heading text-sm text-muted">
                  {w.mastered ? `✓ ${t("dash_mastered")}` : t("dash_word_times", { n: w.times })}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {words.some((w) => !w.mastered) && (
        <button
          type="button"
          onClick={() => navigate("/practice")}
          className="inline-flex min-h-16 items-center justify-center gap-2 rounded-full bg-primary px-6 font-heading text-xl font-semibold text-on-primary shadow-card active:scale-[0.97]"
        >
          <span aria-hidden="true"><Icon name="star" /></span> {t("dash_practice")}
        </button>
      )}
    </section>
  );
}

const BAND_BG = { red: "#FDE2E2", yellow: "#FEF3C7", green: "#DCFCE7" } as const;
const BAND_ICON = { red: "🌱", yellow: "🙂", green: "🌟" } as const;

export function RecentAttempts({ data }: { data: DashboardData }) {
  const { t, lang } = useI18n();
  if (data.recent_attempts.length === 0) return null;
  return (
    <section className="flex flex-col gap-3 rounded-card bg-card p-5 shadow-card md:p-6" data-testid="recent-attempts">
      <h2 className="font-heading text-xl font-semibold">{t("dash_recent_title")}</h2>
      <ul className="flex flex-col gap-2">
        {data.recent_attempts.map((a) => {
          const label = t("dash_recent_item", { date: shortDate(a.date, lang), cwpm: a.cwpm, acc: Math.round(a.accuracy * 100) });
          return (
            <li key={a.attempt_id}>
              <Link
                to={`/result/${a.attempt_id}`}
                aria-label={label}
                className="flex min-h-16 items-center gap-3 rounded-2xl px-3 py-2 transition active:scale-[0.99]"
                style={{ background: BAND_BG[a.band] }}
              >
                <span className="text-2xl" aria-hidden="true">
                  {BAND_ICON[a.band]}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-reading text-base">{a.passage_preview}</span>
                  <span className="text-sm text-muted">{shortDate(a.date, lang)} · {Math.round(a.accuracy * 100)}%</span>
                </span>
                <span className="font-heading text-2xl font-bold">{a.cwpm}</span>
                <span aria-hidden="true" className="text-muted">
                  ›
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function NextSteps({ steps }: { steps: string[] }) {
  const { t } = useI18n();
  return (
    <section className="flex flex-col gap-3 rounded-card bg-[#EEF0FF] p-5 shadow-card md:p-6" data-testid="next-steps">
      <h2 className="font-heading text-xl font-semibold"><Icon name="compass" /> {t("dash_next_title")}</h2>
      <ol className="flex flex-col gap-2">
        {steps.map((s, i) => (
          <li key={i} className="flex items-center gap-3 rounded-2xl bg-card p-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-periwinkle font-heading text-lg font-bold" aria-hidden="true">
              {i + 1}
            </span>
            <span className="flex-1 font-heading text-lg leading-snug">{s}</span>
            <SmallSpeaker text={s} label={t("dash_listen", { label: s })} />
          </li>
        ))}
      </ol>
    </section>
  );
}

export function DashboardSkeleton() {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-4" aria-busy="true" data-testid="dashboard-skeleton">
      <p className="sr-only" role="status">
        {t("dash_loading")}
      </p>
      <div className="h-52 animate-pulse rounded-card bg-card/70 motion-reduce:animate-none" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-32 animate-pulse rounded-card bg-card/70 motion-reduce:animate-none" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-card bg-card/70 motion-reduce:animate-none" />
    </div>
  );
}
