// Top bar. One component, two densities (exactly one back button / title / listen button in the DOM):
//  phone   : big 64px back pill (← + owl), title + connection pill, small secondary "replay" icon.
//  tablet+ : 72px sticky bar — "← वापस", breadcrumb + title | child switcher, connection pill,
//            "पेज सुनें" icon, हिं/EN toggle, keyboard-shortcut help (desktop).
// It is a normal in-flow sticky bar with padding: never negatively positioned, never clipped.
import { Link } from "@/lib/router";
import { ListenButton } from "@/components/page";
import { cx } from "@/lib/cx";
import type { Tier } from "@/hooks/useBreakpoint";
import { useLongPress } from "@/hooks/useLongPress";
import { useI18n } from "@/i18n";
import { useApp } from "@/state/context";
import { ChildSwitcher } from "./ChildSwitcher";
import { ConnectionPill } from "./ConnectionPill";
import { ModelPill } from "./ModelPill";
import { BackArrow, OwlLogo } from "./icons";
import { useScreenMetaStore } from "./screenMeta";
import type { ShellConfig } from "./shellRules";
import { ShortcutsHelp } from "./Shortcuts";
import { useGoBack } from "./useGoBack";

/** Long-press (0.8 s) on the owl starts the demo (hidden easter egg for judges / volunteers). */
function useDemoLongPress() {
  const { enterDemo, demo } = useApp();
  return useLongPress(() => {
    if (!demo) enterDemo();
  }, 800);
}

function CompactLang() {
  const { lang, setLang, t } = useI18n();
  return (
    <div role="radiogroup" aria-label={t("language")} className="flex rounded-full bg-card p-1 shadow-card">
      {(["hi", "en"] as const).map((l) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={lang === l}
          aria-label={l === "hi" ? "हिंदी" : "English"}
          onClick={() => setLang(l)}
          className={cx(
            "min-h-9 min-w-11 rounded-full px-2 font-heading text-base font-semibold",
            lang === l ? "bg-periwinkle text-ink" : "text-muted hover:bg-soft",
          )}
        >
          {l === "hi" ? "हिं" : "EN"}
        </button>
      ))}
    </div>
  );
}

export function TopBar({
  config,
  tier,
  helpOpen,
  setHelpOpen,
}: {
  config: ShellConfig;
  tier: Tier;
  helpOpen: boolean;
  setHelpOpen: (o: boolean) => void;
}) {
  const { t } = useI18n();
  const meta = useScreenMetaStore((s) => s.meta);
  const goBack = useGoBack();
  const lp = useDemoLongPress();
  const title = meta.title || (config.defaultTitle ? t(config.defaultTitle) : t("appName"));
  const phone = tier === "mobile";
  const pressHandlers = {
    onPointerDown: lp.onPointerDown,
    onPointerUp: lp.onPointerUp,
    onPointerLeave: lp.onPointerLeave,
    onPointerCancel: lp.onPointerCancel,
    onContextMenu: lp.onContextMenu,
  };

  return (
    <header
      className={cx(
        "sticky top-0 z-20 border-b bg-cream/90 backdrop-blur-sm",
        phone ? "border-transparent" : "border-ink/10",
      )}
      data-testid="top-bar"
    >
      <div
        className={cx(
          "mx-auto flex w-full items-center gap-3",
          phone ? "max-w-md px-3 py-2" : "min-h-[72px] max-w-[1296px] px-6 py-3 lg:px-12",
        )}
      >
        {config.back ? (
          <button
            type="button"
            onClick={() => {
              if (!lp.wasLongPress()) goBack();
            }}
            aria-label={t("nav_back")}
            title={t("nav_back")}
            data-testid="back-button"
            className={cx(
              "inline-flex shrink-0 select-none items-center justify-center rounded-full bg-card text-ink shadow-card transition hover:bg-soft active:scale-95",
              phone ? "h-16 min-w-16 gap-0.5 px-2" : "h-11 gap-1.5 pl-3 pr-4 font-heading text-lg font-semibold",
            )}
            style={{ WebkitTouchCallout: "none" }}
            {...pressHandlers}
          >
            <BackArrow size={phone ? 28 : 22} />
            {phone ? <OwlLogo size={30} /> : <span>{t("web_back_short")}</span>}
          </button>
        ) : (
          phone && (
            <span
              className="inline-flex h-16 w-16 shrink-0 select-none items-center justify-center"
              style={{ WebkitTouchCallout: "none" }}
              aria-hidden="true"
              {...pressHandlers}
            >
              <OwlLogo size={44} />
            </span>
          )
        )}

        <div className={cx("flex min-w-0 flex-1", phone ? "flex-col items-start gap-0.5" : "flex-col justify-center")}>
          {!phone && config.crumbs.length > 0 && (
            <nav aria-label="breadcrumb" className="text-sm text-muted">
              <ol className="flex items-center gap-1.5">
                {config.crumbs.map((c) => (
                  <li key={c.to} className="flex items-center gap-1.5">
                    <Link to={c.to} className="rounded hover:text-ink hover:underline">
                      {t(c.key)}
                    </Link>
                    <span aria-hidden="true">/</span>
                  </li>
                ))}
              </ol>
            </nav>
          )}
          <p
            id="screen-title"
            tabIndex={-1}
            className={cx("w-full truncate font-heading font-bold leading-tight", phone ? "text-xl" : "text-2xl")}
            data-testid="screen-title"
          >
            {title}
          </p>
          {phone && <ConnectionPill />}
          {phone && <ModelPill />}
        </div>

        {!phone && <ChildSwitcher />}
        {!phone && <ConnectionPill />}
        {!phone && <ModelPill />}
        {meta.speak && (
          <ListenButton text={meta.speak} variant="icon" label={phone ? t("nav_replay") : t("web_listen_page")} testId="topbar-listen" />
        )}
        {!phone && <CompactLang />}
        {tier === "desktop" && <ShortcutsHelp open={helpOpen} setOpen={setHelpOpen} />}
      </div>
    </header>
  );
}
