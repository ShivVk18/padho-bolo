import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Blob as DecorBlob } from "@/components/decor";
import { isDemoUrl } from "@/lib/mode";
import { useApp } from "@/state/context";
import { BottomNav } from "./BottomNav";
import { BackGuardDialog } from "./ConfirmDialog";
import { useScreenMetaStore } from "./screenMeta";
import { shellFor } from "./shellRules";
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

/** Root layout of the data router: top bar, animated content, bottom nav, back-guard dialog. */
export function AppShell() {
  const { pathname } = useLocation();
  const { children } = useApp();
  const config = shellFor(pathname, { hasChildren: (children?.length ?? 0) > 0 });
  const resetMeta = useScreenMetaStore((s) => s.set);
  // Runs before the new page's useScreenMeta effect, so a stale title never shows.
  useLayoutEffect(() => {
    resetMeta({ title: "" });
  }, [pathname, resetMeta]);
  useRouteFocus(pathname);

  const bare = pathname === "/about";
  return (
    <>
      <DemoWatcher />
      {bare ? (
        <ScreenFade>
          <Outlet />
        </ScreenFade>
      ) : (
        <div className="relative min-h-dvh overflow-x-clip bg-cream text-ink">
          <DecorBlob color="#F4A7C0" variant={1} className="pointer-events-none absolute -left-24 -top-24 w-64 opacity-60" />
          <DecorBlob color="#FAD565" variant={2} className="pointer-events-none fixed -bottom-28 -right-24 w-72 opacity-50" />
          {config.topBar && <TopBar config={config} />}
          <main
            id="main"
            className={`relative mx-auto flex w-full flex-col px-4 ${config.wide ? "max-w-4xl" : "max-w-md"} ${
              config.topBar ? "min-h-[calc(100dvh-5rem)]" : "min-h-dvh pt-3"
            } ${config.bottomNav ? "pb-28" : "pb-8"}`}
          >
            <ScreenFade className="flex flex-1 flex-col">
              <Outlet />
            </ScreenFade>
          </main>
          {config.bottomNav && <BottomNav />}
        </div>
      )}
      <BackGuardDialog />
    </>
  );
}
