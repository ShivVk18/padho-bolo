// Seam (owned by Agent 1). While `when` is true, any back navigation (top-bar back, browser back,
// Android hardware back) is intercepted: the shell speaks and shows "पढ़ना रोकें?" with हाँ / नहीं.
// On हाँ it calls `onConfirmLeave()` and then lets the navigation continue.
//
// Implementation: a data-router blocker (same mechanism as `useBlocker`; the router reverts a
// browser/hardware back "pop" and waits). Navigations to /checking/* and /result/* pass through,
// so finishing a reading is never blocked. Outside a data router (e.g. a page test wrapped in
// <MemoryRouter>) the hook only marks the guard active.
import { useContext, useEffect, useRef, useState } from "react";
import { UNSAFE_DataRouterContext, UNSAFE_DataRouterStateContext } from "react-router-dom";
import { useBackGuardStore } from "./backGuardStore";
import { shouldGuardNavigation } from "./shellRules";

export interface BackGuardOptions {
  when: boolean;
  /** called after the parent confirms (e.g. send {"type":"cancel"} and release the mic) */
  onConfirmLeave: () => void;
}

let nextKey = 0;

export function useBackGuard({ when, onConfirmLeave }: BackGuardOptions): void {
  const router = useContext(UNSAFE_DataRouterContext)?.router ?? null;
  const routerState = useContext(UNSAFE_DataRouterStateContext);
  const setActive = useBackGuardStore((s) => s.setActive);
  const setPrompt = useBackGuardStore((s) => s.setPrompt);
  const [key] = useState(() => `padho-back-guard-${++nextKey}`);
  const whenRef = useRef(when);
  const leaveRef = useRef(onConfirmLeave);
  useEffect(() => {
    whenRef.current = when;
    leaveRef.current = onConfirmLeave;
  });

  useEffect(() => {
    setActive(when);
  }, [when, setActive]);
  useEffect(
    () => () => {
      setActive(false);
      setPrompt(null);
    },
    [setActive, setPrompt],
  );

  useEffect(() => {
    if (!router) return;
    router.getBlocker(key, ({ currentLocation, nextLocation }) =>
      whenRef.current ? shouldGuardNavigation(currentLocation.pathname, nextLocation.pathname) : false,
    );
    return () => router.deleteBlocker(key);
  }, [router, key]);

  const blocker = routerState?.blockers.get(key);
  useEffect(() => {
    if (!blocker || blocker.state !== "blocked") return;
    setPrompt({
      confirm: () => {
        setPrompt(null);
        whenRef.current = false;
        try {
          leaveRef.current();
        } finally {
          blocker.proceed();
        }
      },
      cancel: () => {
        setPrompt(null);
        blocker.reset();
      },
    });
  }, [blocker, setPrompt]);

  // Closing the tab / reloading while recording: let the browser ask too.
  useEffect(() => {
    if (!when) return;
    const onUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [when]);
}
