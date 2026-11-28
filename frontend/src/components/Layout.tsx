import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Blob as DecorBlob } from "@/components/decor";
import { useLongPress } from "@/hooks/useLongPress";
import { useI18n } from "@/i18n";
import type { AppMode } from "@/lib/mode";
import { useApp } from "@/state/context";

const MODE_KEY = {
  server: "modeServer",
  browser: "modeBrowser",
  demo: "modeDemo",
  waiting: "modeWaiting",
  checking: "modeWaiting",
} as const satisfies Record<AppMode, string>;

export function ModeBadge() {
  const { mode } = useApp();
  const { t } = useI18n();
  return (
    <span
      className="rounded-full bg-card/90 px-3 py-1 text-sm font-semibold text-muted shadow-card"
      data-testid="mode-badge"
      data-mode={mode}
    >
      {t(MODE_KEY[mode])}
    </span>
  );
}

function OwlLogo() {
  return (
    <svg viewBox="0 0 64 64" width="40" height="40" aria-hidden="true">
      <ellipse cx="32" cy="36" rx="22" ry="24" fill="#8E9BFF" />
      <path d="M14 18 L20 26 L26 16 Z M50 18 L44 26 L38 16 Z" fill="#6B78E5" />
      <ellipse cx="32" cy="44" rx="13" ry="13" fill="#F7EFE4" />
      <circle cx="23" cy="30" r="8" fill="#fff" />
      <circle cx="41" cy="30" r="8" fill="#fff" />
      <circle cx="24" cy="30" r="4" fill="#1E1B2E" />
      <circle cx="40" cy="30" r="4" fill="#1E1B2E" />
      <path d="M29 36 L35 36 L32 41 Z" fill="#F59E0B" />
    </svg>
  );
}

export function Layout({ children, hideSettings }: { children: ReactNode; hideSettings?: boolean }) {
  const { enterDemo, demo } = useApp();
  const { t } = useI18n();
  const lp = useLongPress(() => {
    if (!demo) enterDemo();
  }, 800);

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-cream text-ink">
      <DecorBlob color="#F4A7C0" variant={1} className="pointer-events-none absolute -left-24 -top-24 w-64 opacity-60" />
      <DecorBlob color="#FAD565" variant={2} className="pointer-events-none fixed -bottom-28 -right-24 w-72 opacity-50" />
      <div className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-8">
        <header className="flex items-center justify-between gap-2 py-3">
          <Link
            to="/"
            className="flex min-h-16 select-none items-center gap-2 font-heading text-2xl font-bold text-ink"
            style={{ WebkitTouchCallout: "none" }}
            draggable={false}
            onPointerDown={lp.onPointerDown}
            onPointerUp={lp.onPointerUp}
            onPointerLeave={lp.onPointerLeave}
            onPointerCancel={lp.onPointerCancel}
            onContextMenu={lp.onContextMenu}
            onClick={(e) => {
              if (lp.wasLongPress()) e.preventDefault();
            }}
          >
            <OwlLogo />
            <span>{t("appName")}</span>
          </Link>
          <div className="flex items-center gap-2">
            <ModeBadge />
            {!hideSettings && (
              <Link
                to="/settings"
                aria-label={t("settings")}
                title={t("settings")}
                className="inline-flex h-16 w-16 items-center justify-center rounded-full text-muted hover:bg-card"
              >
                <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="3.2" />
                  <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" strokeLinecap="round" />
                </svg>
              </Link>
            )}
          </div>
        </header>
        <main className="flex flex-1 flex-col">{children}</main>
      </div>
    </div>
  );
}
