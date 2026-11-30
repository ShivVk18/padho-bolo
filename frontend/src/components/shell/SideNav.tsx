// Desktop sidebar (264px) and tablet / reading-focus icon rail (80px). One component, two densities.
// While a reading is being recorded the items look disabled ("पढ़ाई चल रही है"); clicking still asks
// the existing "पढ़ना रोकें?" question via the back guard, so nothing is lost by accident.
import { Link, NavLink, useLocation } from "react-router-dom";
import { Avatar } from "@/components/avatars/Avatar";
import { cx } from "@/lib/cx";
import { Icon } from "@/components/Icon";
import { useStartStory } from "@/components/learn/useStartStory";
import { useI18n } from "@/i18n";
import type { Connection } from "@/lib/mode";
import { useApp } from "@/state/context";
import { useBackGuardStore } from "./backGuardStore";
import { OwlLogo } from "./icons";
import { isItemActive, NAV_ITEMS, type NavItem } from "./navItems";

const DOT: Record<Connection, string> = { online: "#22C55E", starting: "#F59E0B", offline: "#9CA3AF", demo: "#8E9BFF" };
const CONN_KEY = {
  online: "nav_conn_online",
  starting: "nav_conn_starting",
  offline: "nav_conn_offline",
  demo: "nav_conn_demo",
} as const;

function itemClass(rail: boolean, active: boolean, locked: boolean): string {
  return cx(
    "group relative flex w-full items-center rounded-2xl text-left font-heading transition",
    rail ? "min-h-16 flex-col justify-center gap-0.5 px-1 text-xs font-semibold" : "min-h-12 gap-3 px-3 text-lg font-semibold",
    active ? "bg-primary text-on-primary shadow-[0_8px_20px_rgba(245,158,11,0.35)]" : "text-ink hover:bg-soft",
    locked && "opacity-50",
  );
}

function ItemBody({ item, rail }: { item: NavItem; rail: boolean; active?: boolean }) {
  const { t, lang } = useI18n();
  return (
    <>
      
      <span aria-hidden="true" className={cx("flex items-center justify-center", rail ? "" : "w-8")}>
        <Icon name={item.icon} size={rail ? 24 : 22} />
      </span>
      {rail ? (
        <span className="max-w-full truncate leading-tight">{t(item.label)}</span>
      ) : (
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="truncate">{t(item.label)}</span>
          <span className="truncate text-xs font-normal text-muted" lang={lang === "hi" ? "en" : "hi"}>
            {t(item.sub)}
          </span>
        </span>
      )}
    </>
  );
}

export function SideNav({ rail = false }: { rail?: boolean }) {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const { child, connection } = useApp();
  const locked = useBackGuardStore((s) => s.active);
  const story = useStartStory();
  const lockTitle = locked ? t("web_reading_locked") : undefined;

  return (
    <div className={cx("sticky top-0 z-30 h-dvh shrink-0 p-3", rail ? "w-[104px]" : "w-[288px]")}>
    <aside
      className={cx(
        "flex h-full flex-col rounded-[28px] border border-ink/5 bg-card shadow-[0_16px_40px_rgba(30,27,46,0.10)]",
        rail ? "items-center px-2 py-3" : "px-4 py-5",
      )}
      data-testid={rail ? "icon-rail" : "sidebar"}
    >
      <Link
        to="/home"
        className={cx("mb-4 flex items-center gap-2 rounded-2xl font-heading font-bold", rail ? "justify-center p-1" : "px-2 text-2xl")}
        aria-label={`${t("appName")} — ${t("nav_home")}`}
      >
        <OwlLogo size={rail ? 44 : 48} />
        {!rail && <span>{t("appName")}</span>}
      </Link>

      <nav aria-label={t("nav_menu")} className="w-full">
        <ul className="flex flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const active = isItemActive(item, pathname);
            return (
              <li key={item.id}>
                {item.to === "action:read" ? (
                  <button
                    type="button"
                    onClick={story.start}
                    disabled={!child || story.busy}
                    aria-label={t(item.label)}
                    title={lockTitle ?? (rail ? t(item.label) : undefined)}
                    aria-current={active ? "page" : undefined}
                    className={cx(itemClass(rail, active, locked), "disabled:cursor-not-allowed")}
                  >
                    <ItemBody item={item} rail={rail} active={active} />
                  </button>
                ) : (
                  <NavLink
                    to={item.to}
                    end
                    aria-label={t(item.label)}
                    title={lockTitle ?? (rail ? t(item.label) : undefined)}
                    aria-disabled={locked || undefined}
                    className={() => itemClass(rail, active, locked)}
                    aria-current={active ? "page" : undefined}
                  >
                    <ItemBody item={item} rail={rail} active={active} />
                  </NavLink>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-auto flex w-full flex-col gap-3">
        {child && (
          <Link
            to="/children"
            aria-label={t("web_switch_aria", { name: child.name })}
            title={lockTitle}
            className={cx(
              "flex items-center gap-3 rounded-2xl bg-soft transition hover:brightness-[0.97]",
              rail ? "justify-center p-1.5" : "p-3",
              locked && "opacity-50",
            )}
            data-testid="sidebar-child"
          >
            <Avatar id={child.avatar} size={rail ? 44 : 48} />
            {!rail && (
              <span className="flex min-w-0 flex-1 flex-col leading-tight">
                <span className="truncate font-heading text-lg font-bold">{child.name}</span>
                <span className="truncate text-sm text-muted">{t("web_class", { g: child.grade })}</span>
                <span className="mt-0.5 text-sm font-semibold text-[#92400E]">⇄ {t("web_switch")}</span>
              </span>
            )}
          </Link>
        )}
        <p
          className={cx("flex items-center gap-2 text-sm text-ink", rail ? "justify-center" : "px-2")}
          title={t(CONN_KEY[connection])}
          data-testid="sidebar-server"
        >
          <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ background: DOT[connection] }} />
          <span className={rail ? "sr-only" : "truncate"}>{t(CONN_KEY[connection])}</span>
        </p>
        {!rail && (
          <Link to="/" data-testid="about-link" className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm text-muted hover:bg-soft">
            <Icon name="info" /> {t("web_nav_about")}
          </Link>
        )}
      </div>
    </aside>
    </div>
  );
}
