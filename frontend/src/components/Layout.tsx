import type { ReactNode } from "react";
import { ConnectionPill } from "@/components/app/shell/ConnectionPill";

/** v2 name for the connection status pill (kept for pages that still import it). */
export function ModeBadge() {
  return <ConnectionPill />;
}

/**
 * v3: header-less content wrapper. The app shell (`components/shell/AppShell.tsx`) now draws the
 * background, top bar (back, title, replay speaker, connection pill) and bottom nav, so pages that
 * still wrap themselves in <Layout> keep working. `hideSettings` is accepted for compatibility.
 */
export function Layout({ children }: { children: ReactNode; hideSettings?: boolean }) {
  return <div className="flex flex-1 flex-col">{children}</div>;
}
