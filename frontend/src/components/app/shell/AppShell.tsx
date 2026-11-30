import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { NavigationTracker, useLocation } from "@/lib/router";
import { motion, useReducedMotion } from "framer-motion";
import { Blob as DecorBlob } from "@/components/decor";
import { useBreakpoint } from "@/hooks/useBreakpoint";
import { useI18n } from "@/i18n";
import { isDemoUrl } from "@/lib/mode";
import { useApp } from "@/state/context";
import { BottomNav } from "./BottomNav";
import { BackGuardDialog } from "./ConfirmDialog";
import { useScreenMetaStore } from "./screenMeta";
import { documentTitle, isKnownPath, normalisePath, shellFor } from "./shellRules";
import { useShortcuts } from "./useShortcuts";
import { SideNav } from "./SideNav";
import { TopBar } from "./TopBar";

/** Enters demo mode when `?demo=1` appears in the URL during navigation. */
function DemoWatcher() {
  const { search } = useLocation();
  const { demo, enterDemo } = useApp();
  useEffect(() => {
    if (!demo && isDemoUrl(search)) enterDemo();
  }, [search, demo, enterDemo]);
  return null;
}

/**
 * Gentle cross-fade whenever the screen changes. Opacity only: a transform here would
 * become the containing block for the screens' position:fixed elements (bottom
 * buttons, confetti) and make them jump during the transition.
 */
function ScreenFade({ children, className }: { children: ReactNode; className?: string }) {
  const { pathname } = useLocation();
  const reduce = useReducedMotion();
  return (
    <motion.div
      key={pathname}
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/** After a route change, move focus to the page heading (or the top-bar title) for screen readers. */
function useRouteFocus(pathname: string) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const id = window.setTimeout(() => {
      const active = document.activeElement;
      // Respect a page that already focused something itself (e.g. autoFocus on an input).
      if (active && active !== document.body && document.getElementById("main")?.contains(active)) return;
      const target =
        document.querySelector<HTMLElement>("#main h1") ?? document.getElementById("screen-title");
      if (!target) return;
      if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    }, 60);
    return () => window.clearTimeout(id);
  }, [pathname]);
}

/** Narrow single-column screens (forms, one card); everything else uses the 1200px grid. */
const NARROW = /^\/(welcome|setup|children|login|register|checking\/[^/]+)$/;

/** Layout of every app route (app/(app)/layout.tsx). Picks the chrome by breakpoint (see hooks/useBreakpoint):
 *  phone: top bar + content + bottom tabs · tablet: 80px icon rail · desktop: 264px sidebar + 72px top bar.
 *  Reading (/read, /checking) is "focus mode": the desktop sidebar collapses to the icon rail. */
export function AppShell({ children: screen }: { children?: ReactNode }) {
  const { pathname } = useLocation();
  const { children } = useApp();
  const { t } = useI18n();
  const tier = useBreakpoint();
  const config = shellFor(pathname, { hasChildren: (children?.length ?? 0) > 0 });
  const resetMeta = useScreenMetaStore((s) => s.set);
  const metaTitle = useScreenMetaStore((s) => s.meta.title);
  // The help popover belongs to the page it was opened on (closes on navigation).
  const [helpPath, setHelpPath] = useState<string | null>(null);
  const helpOpen = helpPath === pathname;
  const setHelpOpen = useCallback((o: boolean) => setHelpPath(o ? pathname : null), [pathname]);
  const toggleHelp = useCallback(() => setHelpPath((h) => (h === pathname ? null : pathname)), [pathname]);
  // Runs before the new page's useScreenMeta effect, so a stale title never shows.
  useLayoutEffect(() => {
    resetMeta({ title: "" });
  }, [pathname, resetMeta]);
  useRouteFocus(pathname);
  useShortcuts(toggleHelp);

  const fallbackTitle = config.defaultTitle ? t(config.defaultTitle) : "";
  useEffect(() => {
    // Strip a running timer ("पढ़ाई · 0:12") so the tab title doesn't flicker every second.
    document.title =
      normalisePath(pathname) === "/" ? "पढ़ो बोलो — Padho Bolo" : documentTitle(metaTitle || fallbackTitle, t("appName"));
  }, [metaTitle, fallbackTitle, t, pathname]);

  const phone = tier === "mobile";
  const showSideNav = !phone && config.nav;
  const showTopBar = phone ? config.topBar : config.topBar || config.nav;
  const showBottomNav = phone && config.bottomNav;
  const narrow = NARROW.test(normalisePath(pathname)) || !isKnownPath(pathname);

  const bare = normalisePath(pathname) === "/"; // landing page: no sidebar / top bar / bottom nav
  return (
    <>
      <NavigationTracker />
      <DemoWatcher />
      {bare ? (
        <ScreenFade>
          {screen}
        </ScreenFade>
      ) : (
        <div className="relative flex min-h-dvh bg-cream text-ink" data-tier={tier}>
          {showSideNav && <SideNav rail={tier === "tablet" || config.focus} />}
          <div className="relative flex min-w-0 flex-1 flex-col">
            {/* Decorative blobs: behind the content, partly off-canvas, never over controls. */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
              <DecorBlob color="#F4A7C0" variant={1} className="absolute -left-28 -top-28 w-64 opacity-50 lg:w-80" />
              <DecorBlob color="#FAD565" variant={2} className="absolute -bottom-32 -right-28 w-72 opacity-40 lg:w-[28rem]" />
              <DecorBlob color="#8E9BFF" variant={3} className="absolute -right-40 top-1/3 hidden w-96 opacity-15 2xl:block" />
            </div>
            {showTopBar && <TopBar config={config} tier={tier} helpOpen={helpOpen} setHelpOpen={setHelpOpen} />}
            <main
              id="main"
              className={`relative z-10 flex w-full flex-1 flex-col px-4 md:px-8 lg:px-12 ${
                showTopBar ? "pt-4 md:pt-6 lg:pt-8" : "pt-3"
              } ${showBottomNav ? "pb-28" : "pb-8 lg:pb-12"}`}
            >
              <ScreenFade
                className={`mx-auto flex w-full flex-1 flex-col ${narrow ? "max-w-xl" : phone ? "max-w-md" : "max-w-[1200px]"}`}
              >
                {screen}
              </ScreenFade>
            </main>
          </div>
          {showBottomNav && <BottomNav />}
        </div>
      )}
      <BackGuardDialog />
    </>
  );
}
