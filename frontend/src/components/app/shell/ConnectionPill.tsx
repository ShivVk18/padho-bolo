import { Icon, type IconName } from "@/components/Icon";
import { useI18n, type MessageKey } from "@/i18n";
import type { Connection } from "@/lib/mode";
import { useApp } from "@/state/context";

const LOOK: Record<Connection, { key: MessageKey; dot: string; bg: string; icon: IconName }> = {
  online: { key: "nav_conn_online", dot: "#22C55E", bg: "#DCFCE7", icon: "check" },
  starting: { key: "nav_conn_starting", dot: "#F59E0B", bg: "#FEF3C7", icon: "hourglass" },
  offline: { key: "nav_conn_offline", dot: "#9CA3AF", bg: "#F3F4F6", icon: "laptop" },
  demo: { key: "nav_conn_demo", dot: "#8E9BFF", bg: "#E4E8FF", icon: "demo" },
};

/** Small status pill: server connected / starting / offline (in-browser fallback) / demo. Icon + colour + text. */
export function ConnectionPill({ className = "" }: { className?: string }) {
  const { connection } = useApp();
  const { t } = useI18n();
  const look = LOOK[connection];
  return (
    <span
      role="status"
      data-testid="connection-pill"
      data-connection={connection}
      className={`inline-flex max-w-full items-center gap-1.5 truncate rounded-full px-2.5 py-0.5 text-sm font-semibold text-ink ${className}`}
      style={{ background: look.bg }}
    >
      <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: look.dot }} />
      <Icon name={look.icon} size={14} />
      <span className="truncate">{t(look.key)}</span>
    </span>
  );
}
