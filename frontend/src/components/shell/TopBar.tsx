import { SpeakerButton } from "@/components/ui";
import { useLongPress } from "@/hooks/useLongPress";
import { useI18n } from "@/i18n";
import { useApp } from "@/state/context";
import { ConnectionPill } from "./ConnectionPill";
import { BackArrow, OwlLogo } from "./icons";
import { useScreenMetaStore } from "./screenMeta";
import type { ShellConfig } from "./shellRules";
import { useGoBack } from "./useGoBack";

/** Long-press (0.8 s) on the owl starts the demo (hidden easter egg for judges / volunteers). */
function useDemoLongPress() {
  const { enterDemo, demo } = useApp();
  return useLongPress(() => {
    if (!demo) enterDemo();
  }, 800);
}

export function TopBar({ config }: { config: ShellConfig }) {
  const { t } = useI18n();
  const meta = useScreenMetaStore((s) => s.meta);
  const goBack = useGoBack();
  const lp = useDemoLongPress();
  const title = meta.title || (config.defaultTitle ? t(config.defaultTitle) : t("appName"));
  const pressHandlers = {
    onPointerDown: lp.onPointerDown,
    onPointerUp: lp.onPointerUp,
    onPointerLeave: lp.onPointerLeave,
    onPointerCancel: lp.onPointerCancel,
    onContextMenu: lp.onContextMenu,
  };

  return (
    <header className="sticky top-0 z-30 bg-cream/90 backdrop-blur-sm" data-testid="top-bar">
      <div className={`mx-auto flex w-full items-center gap-2 px-3 py-2 ${config.wide ? "max-w-4xl" : "max-w-md"}`}>
        {config.back ? (
          <button
            type="button"
            onClick={() => {
              if (!lp.wasLongPress()) goBack();
            }}
            aria-label={t("nav_back")}
            title={t("nav_back")}
            data-testid="back-button"
            className="inline-flex h-16 min-w-16 shrink-0 select-none items-center justify-center gap-0.5 rounded-full bg-card px-2 text-ink shadow-card transition active:scale-95"
            style={{ WebkitTouchCallout: "none" }}
            {...pressHandlers}
          >
            <BackArrow />
            <OwlLogo size={30} />
          </button>
        ) : (
          <span
            className="inline-flex h-16 w-16 shrink-0 select-none items-center justify-center"
            style={{ WebkitTouchCallout: "none" }}
            aria-hidden="true"
            {...pressHandlers}
          >
            <OwlLogo size={44} />
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
          <p id="screen-title" tabIndex={-1} className="w-full truncate font-heading text-xl font-bold leading-tight outline-none" data-testid="screen-title">
            {title}
          </p>
          <ConnectionPill />
        </div>
        {meta.speak && <SpeakerButton text={meta.speak} label={t("nav_replay")} />}
      </div>
    </header>
  );
}
