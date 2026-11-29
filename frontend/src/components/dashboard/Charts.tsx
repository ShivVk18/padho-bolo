// Dashboard charts (Recharts + design tokens). Each chart has a spoken-style aria summary
// (role="img") and a visually-hidden data table next to it for screen readers.
import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DashboardData } from "@contracts/types";
import { useI18n } from "@/i18n";
import { shortDate } from "./format";

const AXIS = { fill: "#6B6880", fontSize: 12 };
const GRID = "#F7EFE4";
const BAND_STRONG = { red: "#EF4444", yellow: "#F59E0B", green: "#22C55E" } as const;

function ChartCard({
  title,
  summary,
  children,
  table,
  testId,
}: {
  title: string;
  summary: string;
  children: ReactNode;
  table: ReactNode;
  testId: string;
}) {
  return (
    <figure className="m-0 flex flex-col gap-2 rounded-card bg-card p-5 shadow-card md:p-6" data-testid={testId}>
      <figcaption className="font-heading text-lg font-semibold text-ink">{title}</figcaption>
      <div role="img" aria-label={summary}>
        {children}
      </div>
      <p className="text-sm text-muted">{summary}</p>
      {table}
    </figure>
  );
}

function SrTable({ caption, rows }: { caption: string; rows: [string, string | number][] }) {
  const { t } = useI18n();
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">{t("dash_col_date")}</th>
          <th scope="col">{t("dash_col_value")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([a, b], i) => (
          <tr key={i}>
            <td>{a}</td>
            <td>{b}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Empty() {
  const { t } = useI18n();
  return <p className="flex h-40 items-center justify-center rounded-2xl bg-soft text-muted">{t("dash_chart_empty")}</p>;
}

interface DotProps {
  cx?: number;
  cy?: number;
  index?: number;
  payload?: { band?: keyof typeof BAND_STRONG };
}

export function CwpmChart({ data }: { data: DashboardData }) {
  const { t, lang } = useI18n();
  const { cwpm_trend: pts, benchmark: b } = data;
  const rows = pts.map((p) => ({ label: shortDate(p.date, lang), cwpm: p.cwpm, band: p.band }));
  const max = Math.max(b.grade_target_high + 10, ...pts.map((p) => p.cwpm + 5));
  const summary = pts.length
    ? t("dash_chart_cwpm_summary", {
        count: pts.length,
        first: pts[0].cwpm,
        last: pts[pts.length - 1].cwpm,
        low: b.grade_target_low,
        high: b.grade_target_high,
      })
    : t("dash_chart_empty");
  return (
    <ChartCard
      title={t("dash_chart_cwpm")}
      summary={summary}
      testId="chart-cwpm"
      table={<SrTable caption={t("dash_chart_cwpm")} rows={rows.map((r) => [r.label, r.cwpm])} />}
    >
      {pts.length === 0 ? (
        <Empty />
      ) : (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={{ top: 12, right: 12, bottom: 4, left: -16 }}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <ReferenceArea
                y1={b.grade_target_low}
                y2={b.grade_target_high}
                fill="#DCFCE7"
                fillOpacity={0.9}
                ifOverflow="extendDomain"
                label={{ value: `${t("dash_chart_goal")} ${b.grade_target_low}–${b.grade_target_high}`, position: "insideTopLeft", fill: "#15803D", fontSize: 12 }}
              />
              <XAxis dataKey="label" tick={AXIS} axisLine={false} tickLine={false} minTickGap={16} />
              <YAxis tick={AXIS} axisLine={false} tickLine={false} allowDecimals={false} domain={[0, max]} />
              <Tooltip
                formatter={(v) => [`${v} ${t("dash_wpm_unit")}`, ""]}
                separator=""
                contentStyle={{ borderRadius: 16, border: "none", boxShadow: "0 8px 24px rgba(30,27,46,0.12)" }}
              />
              <Line
                type="monotone"
                dataKey="cwpm"
                stroke="#8E9BFF"
                strokeWidth={3}
                isAnimationActive={false}
                dot={(p: DotProps) => (
                  <circle
                    key={p.index}
                    cx={p.cx}
                    cy={p.cy}
                    r={5}
                    fill={BAND_STRONG[p.payload?.band ?? "yellow"]}
                    stroke="#fff"
                    strokeWidth={2}
                  />
                )}
                activeDot={{ r: 7, stroke: "#fff", strokeWidth: 2 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

export function AccuracyChart({ data }: { data: DashboardData }) {
  const { t, lang } = useI18n();
  const rows = data.accuracy_trend.map((p) => ({ label: shortDate(p.date, lang), pct: Math.round(p.accuracy * 100) }));
  const summary = rows.length
    ? t("dash_chart_accuracy_summary", { count: rows.length, last: rows[rows.length - 1].pct })
    : t("dash_chart_empty");
  return (
    <ChartCard
      title={t("dash_chart_accuracy")}
      summary={summary}
      testId="chart-accuracy"
      table={<SrTable caption={t("dash_chart_accuracy")} rows={rows.map((r) => [r.label, `${r.pct}%`])} />}
    >
      {rows.length === 0 ? (
        <Empty />
      ) : (
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={{ top: 12, right: 12, bottom: 4, left: -16 }}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="label" tick={AXIS} axisLine={false} tickLine={false} minTickGap={16} />
              <YAxis tick={AXIS} axisLine={false} tickLine={false} domain={[0, 100]} ticks={[0, 50, 100]} unit="%" />
              <Tooltip
                formatter={(v) => [`${v}%`, ""]}
                separator=""
                contentStyle={{ borderRadius: 16, border: "none", boxShadow: "0 8px 24px rgba(30,27,46,0.12)" }}
              />
              <Line type="monotone" dataKey="pct" stroke="#F59E0B" strokeWidth={3} dot={{ r: 4, fill: "#F59E0B" }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

export function ErrorMixChart({ data }: { data: DashboardData }) {
  const { t } = useI18n();
  const m = data.error_mix;
  const rows = [
    { key: "wrong", icon: "✗", label: t("dash_err_wrong"), value: m.wrong, color: "#EF4444" },
    { key: "skipped", icon: "—", label: t("dash_err_skipped"), value: m.skipped, color: "#9CA3AF" },
    { key: "check", icon: "?", label: t("dash_err_check"), value: m.check, color: "#F59E0B" },
    { key: "pauses", icon: "⏸", label: t("dash_err_pauses"), value: m.long_pauses, color: "#8E9BFF" },
  ];
  const summary = t("dash_chart_errors_summary", { wrong: m.wrong, skipped: m.skipped, check: m.check, pauses: m.long_pauses });
  const chartRows = rows.map((r) => ({ name: `${r.icon} ${r.label}`, value: r.value, color: r.color }));
  return (
    <ChartCard
      title={t("dash_chart_errors")}
      summary={summary}
      testId="chart-errors"
      table={<SrTable caption={t("dash_chart_errors")} rows={rows.map((r) => [r.label, r.value])} />}
    >
      <div className="h-44 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartRows} layout="vertical" margin={{ top: 4, right: 32, bottom: 4, left: 8 }} barCategoryGap={8}>
            <XAxis type="number" hide allowDecimals={false} />
            <YAxis type="category" dataKey="name" width={110} tick={{ ...AXIS, fill: "#1E1B2E", fontSize: 14 }} axisLine={false} tickLine={false} />
            <Bar dataKey="value" radius={[0, 8, 8, 0]} isAnimationActive={false} minPointSize={3}>
              {chartRows.map((r) => (
                <Cell key={r.name} fill={r.color} />
              ))}
              <LabelList dataKey="value" position="right" fill="#1E1B2E" fontSize={14} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

const CAL_SHADES = ["#F7EFE4", "#FDE7C2", "#FBC56B", "#F59E0B", "#D97706"];

export function ActivityCalendar({ data }: { data: DashboardData }) {
  const { t, lang } = useI18n();
  const days = data.activity_calendar;
  const active = days.filter((d) => d.attempts > 0).length;
  const summary = t("dash_chart_calendar_summary", { days: active });
  return (
    <ChartCard
      title={t("dash_chart_calendar")}
      summary={summary}
      testId="chart-calendar"
      table={<SrTable caption={t("dash_chart_calendar")} rows={days.filter((d) => d.attempts > 0).map((d) => [shortDate(d.date, lang), d.attempts])} />}
    >
      <div className="grid grid-cols-7 gap-2 py-1" data-testid="calendar-grid">
        {days.map((d) => (
          <span
            key={d.date}
            title={t("dash_calendar_day", { date: shortDate(d.date, lang), n: d.attempts })}
            data-attempts={d.attempts}
            className="mx-auto aspect-square w-full max-w-9 rounded-full"
            style={{ background: CAL_SHADES[Math.min(d.attempts, CAL_SHADES.length - 1)] }}
          />
        ))}
      </div>
    </ChartCard>
  );
}
