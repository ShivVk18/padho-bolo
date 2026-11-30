// All-children overview list with sort + health filter (tutor / volunteer view).
import { useState } from "react";
import { useBreakpoint } from "@/hooks/useBreakpoint";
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
import { Icon } from "@/components/Icon";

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
        <Icon name="sparkles" /> {t("dash_status_new")}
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
  const [query, setQuery] = useState("");
  const tier = useBreakpoint();
  const needle = query.trim().toLowerCase();
  const shown = sortFilterOverview(rows, sort, filter).filter((r) => !needle || r.name.toLowerCase().includes(needle));
  const filterLabel = (f: OverviewFilter) =>
    f === "all" ? t("dash_filter_all") : f === "new" ? t("dash_status_new") : t(HEALTH_LABEL[f]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-card bg-card p-5 shadow-card md:p-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <label className="flex flex-1 items-center gap-3 font-heading text-lg">
          <span aria-hidden="true"><Icon name="search" /></span>
          <span className="sr-only">{t("web_search")}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("web_search")}
            className="min-h-12 w-full flex-1 rounded-full border-2 border-soft bg-cream px-4 font-heading text-lg outline-none focus-visible:border-periwinkle"
            data-testid="overview-search"
          />
        </label>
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
        </div>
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
        <p className="rounded-card bg-card p-5 text-center font-heading text-lg shadow-card">
          {needle ? t("web_no_match") : t("dash_all_none_filter")}
        </p>
      ) : tier === "desktop" ? (
        <OverviewTable rows={shown} sort={sort} setSort={setSort} onOpen={onOpen} />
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

const SORTABLE: Partial<Record<"name" | "wpm" | "health" | "active", OverviewSort>> = {
  name: "name",
  wpm: "wpm",
  health: "health",
  active: "recent",
};

/** Desktop data table: sortable headers, whole row clickable (the name is the keyboard target). */
function OverviewTable({
  rows,
  sort,
  setSort,
  onOpen,
}: {
  rows: OverviewChild[];
  sort: OverviewSort;
  setSort: (s: OverviewSort) => void;
  onOpen: (c: OverviewChild) => void;
}) {
  const { t, lang } = useI18n();
  const head = (key: keyof typeof SORTABLE | null, label: string, align = "text-left") => {
    const id = key ? SORTABLE[key] : undefined;
    return (
      <th scope="col" className={`px-3 py-3 text-sm font-semibold text-muted ${align}`} aria-sort={id && sort === id ? "descending" : undefined}>
        {id ? (
          <button type="button" onClick={() => setSort(id)} className="inline-flex min-h-9 items-center gap-1 rounded-lg hover:text-ink">
            {label} <span aria-hidden="true">{sort === id ? "▼" : "↕"}</span>
          </button>
        ) : (
          label
        )}
      </th>
    );
  };
  return (
    <div className="overflow-x-auto rounded-card bg-card p-3 shadow-card" data-testid="overview-list">
      <table className="w-full min-w-[860px] border-separate border-spacing-y-1">
        <thead>
          <tr>
            {head("name", t("web_col_name"))}
            {head(null, t("web_col_class"))}
            {head(null, t("web_col_level"))}
            {head("wpm", t("web_col_last_wpm"), "text-right")}
            {head(null, t("web_col_trend"))}
            {head("health", t("web_col_health"))}
            {head("active", t("web_col_active"))}
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr
              key={c.id}
              onClick={() => onOpen(c)}
              data-testid="overview-row"
              data-child={c.id}
              className="cursor-pointer bg-soft/40 transition hover:bg-soft"
            >
              <td className="rounded-l-xl px-3 py-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpen(c);
                  }}
                  aria-label={t("dash_open_child", { name: c.name })}
                  className="flex items-center gap-3 rounded-xl text-left"
                >
                  <Avatar id={c.avatar} size={44} />
                  <span className="font-heading text-lg font-bold">{c.name}</span>
                </button>
              </td>
              <td className="px-3 py-2">{t("gradeLabel", { n: c.grade })}</td>
              <td className="px-3 py-2"><Icon name="star" /> {c.level}</td>
              <td className="px-3 py-2 text-right font-heading text-xl font-bold">{c.last_cwpm ?? "—"}</td>
              <td className="px-3 py-2 font-semibold" style={{ color: TREND_COLOR[c.trend] }} data-trend={c.trend}>
                <span aria-hidden="true">{TREND_ARROW[c.trend]}</span> {t(TREND_LABEL[c.trend])}
              </td>
              <td className="px-3 py-2">
                <HealthChip status={c.health_status} />
              </td>
              <td className="rounded-r-xl px-3 py-2 text-sm text-muted">
                {c.last_active ? shortDate(c.last_active, lang) : t("dash_never")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
