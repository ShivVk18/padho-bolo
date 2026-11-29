// All-children overview list with sort + health filter (tutor / volunteer view).
import { useState } from "react";
import type { OverviewChild } from "@contracts/types";
import { Avatar } from "@/components/avatars/Avatar";
import { useI18n } from "@/i18n";
import {
  HEALTH_BG,
  HEALTH_COLOR,
  HEALTH_ICON,
  HEALTH_LABEL,
  shortDate,
  sortFilterOverview,
  TREND_ARROW,
  TREND_COLOR,
  TREND_LABEL,
  type OverviewFilter,
  type OverviewSort,
} from "./format";

const SORTS: { id: OverviewSort; key: "dash_sort_health" | "dash_sort_name" | "dash_sort_wpm" | "dash_sort_recent" }[] = [
  { id: "health", key: "dash_sort_health" },
  { id: "recent", key: "dash_sort_recent" },
  { id: "wpm", key: "dash_sort_wpm" },
  { id: "name", key: "dash_sort_name" },
];
const FILTERS: OverviewFilter[] = ["all", "needs_support", "growing", "strong", "new"];

export function HealthChip({ status }: { status: OverviewChild["health_status"] }) {
  const { t } = useI18n();
  if (!status)
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-soft px-3 py-1 text-sm font-semibold" data-status="new">
        ✨ {t("dash_status_new")}
      </span>
    );
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold"
      style={{ background: HEALTH_BG[status], boxShadow: `inset 0 0 0 2px ${HEALTH_COLOR[status]}` }}
      data-status={status}
    >
      <span aria-hidden="true">{HEALTH_ICON[status]}</span> {t(HEALTH_LABEL[status])}
    </span>
  );
}

export function OverviewList({ rows, onOpen }: { rows: OverviewChild[]; onOpen: (c: OverviewChild) => void }) {
  const { t, lang } = useI18n();
  const [sort, setSort] = useState<OverviewSort>("health");
  const [filter, setFilter] = useState<OverviewFilter>("all");
  const shown = sortFilterOverview(rows, sort, filter);
  const filterLabel = (f: OverviewFilter) =>
    f === "all" ? t("dash_filter_all") : f === "new" ? t("dash_status_new") : t(HEALTH_LABEL[f]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-card bg-card p-4 shadow-card">
        <label className="flex items-center gap-3 font-heading text-lg">
          <span>↕️ {t("dash_all_sort")}</span>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as OverviewSort)}
            className="min-h-12 flex-1 rounded-full bg-soft px-4 font-heading text-lg"
            data-testid="overview-sort"
          >
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>
                {t(s.key)}
              </option>
            ))}
          </select>
        </label>
        <div role="group" aria-label={t("dash_filter")} className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              data-testid={`filter-${f}`}
              className={`min-h-12 rounded-full px-4 font-heading text-base shadow-card ${filter === f ? "bg-primary text-on-primary" : "bg-soft text-ink"}`}
            >
              {filterLabel(f)}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-card bg-card p-5 text-center font-heading text-lg shadow-card">{t("dash_all_empty")}</p>
      ) : shown.length === 0 ? (
        <p className="rounded-card bg-card p-5 text-center font-heading text-lg shadow-card">{t("dash_all_none_filter")}</p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2" data-testid="overview-list">
          {shown.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onOpen(c)}
                aria-label={t("dash_open_child", { name: c.name })}
                data-testid="overview-row"
                data-child={c.id}
                className="flex w-full items-center gap-3 rounded-card bg-card p-4 text-left shadow-card transition active:scale-[0.99]"
              >
                <Avatar id={c.avatar} size={56} />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="truncate font-heading text-xl font-bold">{c.name}</span>
                  <span className="text-sm text-muted">
                    {t("gradeLabel", { n: c.grade })} · {t("dash_level", { n: c.level })} · {c.reading_language === "hi" ? "अ" : "A"}
                  </span>
                  <HealthChip status={c.health_status} />
                  <span className="text-xs text-muted">
                    {c.last_active ? t("dash_last_active", { date: shortDate(c.last_active, lang) }) : t("dash_never")}
                  </span>
                </span>
                <span className="flex flex-col items-end">
                  <span className="font-heading text-3xl font-bold">{c.last_cwpm ?? "—"}</span>
                  <span className="text-xs text-muted">{t("dash_wpm_unit")}</span>
                  <span className="text-sm font-semibold" style={{ color: TREND_COLOR[c.trend] }} data-trend={c.trend}>
                    <span aria-hidden="true">{TREND_ARROW[c.trend]}</span> {t(TREND_LABEL[c.trend])}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
