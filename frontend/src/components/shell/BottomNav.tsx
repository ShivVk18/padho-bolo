import { NavLink } from "react-router-dom";
import { useI18n } from "@/i18n";
import { Icon } from "@/components/Icon";
import { NAV_ITEMS } from "./navItems";

const TABS = NAV_ITEMS.filter((i) => i.tab);

/** Phone only (< 768px): four big icon tabs with short Hindi labels. Active tab is orange. */
export function BottomNav() {
  const { t } = useI18n();
  return (
    <nav
      aria-label={t("nav_menu")}
      data-testid="bottom-nav"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-soft bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm"
    >
      <ul className="mx-auto grid max-w-md grid-cols-4 gap-1 px-2 py-1.5">
        {TABS.map((tab) => (
          <li key={tab.id}>
            <NavLink
              to={tab.to}
              end
              aria-label={t(tab.label)}
              className={({ isActive }) =>
                `flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-2xl font-heading text-base font-semibold transition active:scale-95 ${
                  isActive ? "bg-primary/15 text-[#92400E]" : "text-muted hover:bg-soft"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    aria-hidden="true"
                    className={`flex h-9 w-12 items-center justify-center rounded-full ${isActive ? "bg-primary text-on-primary" : ""}`}
                  >
                    <Icon name={tab.icon} size={22} />
                  </span>
                  <span>{t(tab.label)}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
