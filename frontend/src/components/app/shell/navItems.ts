// The app's main sections, shared by the sidebar (desktop), icon rail (tablet) and bottom nav (phone).
import type { IconName } from "@/components/Icon";
import type { MessageKey } from "@/i18n";

export interface NavItem {
  id: string;
  /** route; "read" is an action (starts the next story) */
  to: string | "action:read";
  icon: IconName;
  label: MessageKey;
  /** small English (or Hindi, in English UI) sub-label on desktop */
  sub: MessageKey;
  /** shown in the phone's 4-tab bottom bar */
  tab?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { id: "home", to: "/home", icon: "home", label: "nav_home", sub: "web_sub_home", tab: true },
  { id: "read", to: "action:read", icon: "book", label: "web_nav_read", sub: "web_sub_read" },
  { id: "practice", to: "/practice", icon: "star", label: "nav_practice", sub: "web_sub_practice", tab: true },
  { id: "progress", to: "/dashboard", icon: "trend", label: "nav_progress", sub: "web_sub_progress", tab: true },
  { id: "all", to: "/dashboard/all", icon: "users", label: "web_nav_all", sub: "web_sub_all" },
  { id: "settings", to: "/settings", icon: "settings", label: "nav_settings", sub: "web_sub_settings", tab: true },
];

/** NavLink "end" matching: /dashboard must not light up on /dashboard/all. */
export function isItemActive(item: NavItem, pathname: string): boolean {
  if (item.to === "action:read") return pathname.startsWith("/read/") || pathname.startsWith("/checking/");
  if (item.to === "/dashboard") return pathname === "/dashboard";
  if (item.to === "/home") return pathname === "/home";
  return pathname === item.to || pathname.startsWith(item.to + "/");
}
