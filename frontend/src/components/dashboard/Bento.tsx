// Modern "bento" dashboard cards (layout inspired by contemporary analytics dashboards; Padho Bolo palette).
// Speed bars with the latest reading highlighted, month calendar, AI-style summary, error donut, recent readings.
import { Bar, BarChart, Cell, Pie, PieChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Link } from "react-router-dom";
import type { DashboardData } from "@contracts/types";
import { BandChip, ListenButton } from "@/components/page";
import { useI18n } from "@/i18n";
import { cx } from "@/lib/cx";
import { HEALTH_LABEL, pct, shortDate } from "./format";
import { HealthRing } from "./HealthRing";
import { Icon } from "@/components/Icon";

/** Visually hidden data table so screen readers get every number behind a chart. */
function SrTable({ caption, rows }: { caption: string; rows: [string, string | number][] }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <tbody>
        {rows.map(([a, b], i) => (
          <tr key={i}>
            <th scope="row">{a}</th>
            <td>{b}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const card = "min-w-0 rounded-[28px] border border-ink/5 bg-card p-5 shadow-[0_10px_30px_rgba(30,27,46,0.07)] md:p-6";
const ORANGE = "#F59E0B";
const MUTED_BAR = "#F3E9DA";

/** Big number + delta + bar per reading; the latest bar is highlighted, the class target is a shaded band. */
export function SpeedCard({ data }: { data: DashboardData }) {
  const { t, lang } = useI18n();
  const pts = data.cwpm_trend.slice(-12);
  const latest = data.kpis.latest_cwpm;
  const change = data.kpis.change_vs_prev_7d;
  const rows = pts.map((p, i) => ({ label: shortDate(p.date, lang), cwpm: p.cwpm, last: i === pts.length - 1 }));
  const max = Math.max(data.benchmark.grade_target_high + 10, ...rows.map((r) => r.cwpm));
  const summary = t("web_speed_summary", { n: latest ?? 0, low: data.benchmark.grade_target_low, high: data.benchmark.grade_target_high });
  return (
    <section className={cx(card, "flex flex-col gap-3")} data-testid="chart-cwpm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-heading text-lg font-semibold text-muted"><Icon name="zap" /> {t("web_speed_title")}</h2>
          <p className="mt-1 flex flex-wrap items-baseline gap-3">
            <span className="font-heading text-5xl font-bold leading-none">{latest ?? "—"}</span>
            <span className="text-muted">{t("web_wpm_unit")}</span>
            {change !== null && (
              <span
                className={cx(
                  "rounded-full px-2.5 py-0.5 text-sm font-bold",
                  change >= 0 ? "bg-band-green text-[#15803D]" : "bg-band-yellow text-[#92400E]",
                )}
              >
                {change >= 0 ? "▲" : "▼"} {change >= 0 ? `+${change}` : change}
              </span>
            )}
            {change !== null && <span className="text-sm text-muted">{t("web_vs_last_week")}</span>}
          </p>
        </div>
        <p className="rounded-full bg-band-green px-3 py-1 text-sm font-semibold">
          <Icon name="target" /> {lang === "hi" ? data.benchmark.label_hi : data.benchmark.label_en}
        </p>
      </div>
      <div role="img" aria-label={summary} className="h-56 md:h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 22, right: 4, bottom: 0, left: -20 }} barCategoryGap="18%">
            <defs>
              <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="6" height="6" fill={MUTED_BAR} />
                <line x1="0" y1="0" x2="0" y2="6" stroke="#E8DAC4" strokeWidth="3" />
              </pattern>
            </defs>
            <ReferenceArea y1={data.benchmark.grade_target_low} y2={data.benchmark.grade_target_high} fill="#DCFCE7" fillOpacity={0.6} />
            <XAxis dataKey="label" tick={{ fill: "#6B6880", fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis domain={[0, max]} tick={{ fill: "#6B6880", fontSize: 12 }} axisLine={false} tickLine={false} />
            <Tooltip cursor={{ fill: "rgba(142,155,255,0.08)" }} formatter={(v) => [`${v} ${t("web_wpm_unit")}`, ""]} />
            <Bar dataKey="cwpm" radius={[14, 14, 14, 14]} isAnimationActive={false} label={{ position: "top", fill: "#1E1B2E", fontSize: 12, fontWeight: 700 }}>
              {rows.map((r, i) => (
                <Cell key={i} fill={r.last ? ORANGE : "url(#hatch)"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <SrTable caption={t("web_speed_title")} rows={rows.map((r) => [r.label, r.cwpm])} />
    </section>
  );
}

/** Month-style calendar of the last 5 weeks (35 days): reading days highlighted, today ringed. */
export function CalendarCard({ data }: { data: DashboardData }) {
  const { t, lang } = useI18n();
  const days = data.activity_calendar;
  const firstIso = days[0]?.date ?? "2026-01-05";
  const lastIso = days[days.length - 1]?.date ?? firstIso;
  const first = new Date(firstIso);
  const month = new Intl.DateTimeFormat(lang === "hi" ? "hi-IN" : "en-IN", { month: "long", year: "numeric" }).format(new Date(lastIso));
  const weekday = new Intl.DateTimeFormat(lang === "hi" ? "hi-IN" : "en-IN", { weekday: "narrow" });
  const heads = Array.from({ length: 7 }, (_, i) => weekday.format(new Date(first.getTime() + i * 864e5)));
  const active = days.filter((d) => d.attempts > 0).length;
  return (
    <section className={cx(card, "flex flex-col gap-4")} data-testid="calendar-card">
      <div className="flex items-center justify-between">
        <h2 className="font-heading text-lg font-semibold"><Icon name="calendar" /> {month}</h2>
        <span className="rounded-full bg-soft px-3 py-1 text-sm">{t("web_days_read", { n: active })}</span>
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center text-xs text-muted" aria-hidden="true">
        {heads.map((h, i) => (
          <span key={i}>{h}</span>
        ))}
      </div>
      <ol className="grid grid-cols-7 gap-1.5" data-testid="calendar-grid" aria-label={t("web_days_read", { n: active })}>
        {days.map((d, i) => {
          const last = i === days.length - 1;
          const n = new Date(d.date).getDate();
          return (
            <li
              key={d.date}
              title={`${d.date}: ${d.attempts}`}
              className={cx(
                "flex aspect-square items-center justify-center rounded-xl font-heading text-sm font-semibold",
                d.attempts >= 2 ? "bg-primary text-on-primary" : d.attempts === 1 ? "bg-primary/35 text-ink" : "bg-soft text-muted",
                last && "ring-2 ring-periwinkle ring-offset-2",
              )}
            >
              {n}
            </li>
          );
        })}
      </ol>
      <SrTable caption={month} rows={days.map((d) => [d.date, d.attempts])} />
      <div className="mt-auto flex items-center gap-3 rounded-2xl bg-soft p-3">
        <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-full bg-card text-xl">
          <Icon name="flame" />
        </span>
        <p className="font-heading text-3xl font-bold leading-none">{data.kpis.streak_days}</p>
        <p className="text-sm text-muted">{t("web_streak")} · {t("web_minutes", { n: data.kpis.minutes_read_7d })}</p>
      </div>
    </section>
  );
}

/** Summary in words (deterministic, spoken) + health ring + two mini tiles. */
export function SummaryCard({ data }: { data: DashboardData }) {
  const { t, lang } = useI18n();
  const rh = data.reading_health;
  const summary = lang === "hi" ? rh.summary_hi : rh.summary_en;
  return (
    <section className={cx(card, "flex flex-col gap-4")} data-testid="dashboard-header">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-heading text-lg font-semibold"><Icon name="sparkles" /> {t("web_summary_title")}</h2>
        <ListenButton text={summary} variant="icon" label={t("dash_listen_summary")} />
      </div>
      <p className="font-heading text-lg leading-snug" data-testid="health-summary">
        {summary}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col items-center justify-center rounded-2xl bg-soft p-3">
          <HealthRing score={rh.score} status={rh.status} size={136} />
        </div>
        <div className="flex flex-col gap-3">
          <div className="flex-1 rounded-2xl bg-soft p-3">
            <p className="text-xs text-muted">{t("dash_health")}</p>
            <p className="font-heading text-lg font-bold">{t(HEALTH_LABEL[rh.status])}</p>
          </div>
          <div className="flex-1 rounded-2xl bg-soft p-3">
            <p className="text-xs text-muted"><Icon name="medal" /> {t("dash_kpi_mastered")}</p>
            <p className="font-heading text-2xl font-bold">{data.kpis.words_mastered}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

const MIX = [
  { key: "wrong", color: "#EF4444", icon: "✕", label: "web_mix_wrong" },
  { key: "skipped", color: "#9CA3AF", icon: "–", label: "web_mix_skipped" },
  { key: "check", color: ORANGE, icon: "?", label: "web_mix_check" },
  { key: "long_pauses", color: "#8E9BFF", icon: "॥", label: "web_mix_pauses" },
] as const;

/** Donut of this week's mistakes by kind, total in the middle, one-line insight. */
export function ErrorDonut({ data }: { data: DashboardData }) {
  const { t } = useI18n();
  const rows = MIX.map((m) => ({ ...m, value: data.error_mix[m.key] }));
  const total = rows.reduce((s, r) => s + r.value, 0);
  const top = [...rows].sort((a, b) => b.value - a.value)[0];
  const insight = total === 0 ? t("web_mix_none") : t("web_mix_top", { kind: t(top.label) });
  return (
    <section className={cx(card, "flex flex-col gap-3")} data-testid="error-mix">
      <h2 className="font-heading text-lg font-semibold"><Icon name="puzzle" /> {t("web_mix_title")}</h2>
      <div className="flex items-center gap-4">
        <div className="relative h-36 w-36 shrink-0" role="img" aria-label={`${insight} ${rows.map((r) => `${t(r.label)} ${r.value}`).join(", ")}`}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={total ? rows : [{ key: "none", value: 1, color: "#F3E9DA" }]}
                dataKey="value"
                innerRadius="68%"
                outerRadius="100%"
                paddingAngle={total ? 4 : 0}
                cornerRadius={8}
                isAnimationActive={false}
                stroke="none"
              >
                {(total ? rows : [{ color: "#F3E9DA" }]).map((r, i) => (
                  <Cell key={i} fill={r.color} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-heading text-3xl font-bold leading-none">{total}</span>
            <span className="text-xs text-muted">{t("web_mix_total")}</span>
          </div>
        </div>
        <ul className="flex flex-1 flex-col gap-1.5 text-sm">
          {rows.map((r) => (
            <li key={r.key} className="flex items-center gap-2">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: r.color }} />
              <span className="flex-1">
                <span aria-hidden="true">{r.icon}</span> {t(r.label)}
              </span>
              <span className="font-semibold">{r.value}</span>
            </li>
          ))}
        </ul>
      </div>
      <SrTable caption={t("web_mix_title")} rows={rows.map((r) => [t(r.label), r.value])} />
      <p className="mt-auto rounded-2xl bg-soft px-3 py-2 text-sm"><Icon name="idea" /> {insight}</p>
    </section>
  );
}

/** Recent readings (like an invoice list): date, colour band, story, speed; accuracy meter on top. */
export function RecentCard({ data }: { data: DashboardData }) {
  const { t, lang } = useI18n();
  const acc = pct(data.kpis.accuracy_7d);
  const segments = 32;
  const on = acc === null ? 0 : Math.round((acc / 100) * segments);
  return (
    <section className={cx(card, "flex flex-col gap-3")} data-testid="recent-attempts">
      <h2 className="font-heading text-lg font-semibold"><Icon name="history" /> {t("web_recent")}</h2>
      <div className="flex items-center gap-3 rounded-2xl bg-soft px-3 py-2" role="img" aria-label={`${t("dash_kpi_accuracy")}: ${acc ?? "—"}%`}>
        <span className="text-sm text-muted">{t("web_accuracy")}</span>
        <span className="flex flex-1 gap-[3px]" aria-hidden="true">
          {Array.from({ length: segments }, (_, i) => (
            <span key={i} className={cx("h-5 flex-1 rounded-sm", i < on ? "bg-primary" : "bg-card")} />
          ))}
        </span>
        <span className="font-heading text-lg font-bold">{acc ?? "—"}%</span>
      </div>
      <ul className="flex flex-col divide-y divide-soft">
        {data.recent_attempts.map((a) => (
          <li key={a.attempt_id}>
            <Link
              to={`/result/${a.attempt_id}`}
              aria-label={t("web_open_result", { date: shortDate(a.date, lang) })}
              className="flex min-h-14 items-center gap-3 rounded-xl px-1 py-2 hover:bg-soft"
            >
              <span className="w-16 shrink-0 text-sm">
                <span className="block font-semibold">{shortDate(a.date, lang)}</span>
              </span>
              <BandChip band={a.band} />
              <span className="min-w-0 flex-1 truncate font-reading text-sm text-muted">{a.passage_preview}</span>
              <span className="font-heading text-lg font-bold">{a.cwpm}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
