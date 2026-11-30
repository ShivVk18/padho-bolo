// Seam (owned by Agent 1). While `when` is true, any back navigation (top-bar back, browser back,
// Android hardware back) is intercepted: the shell speaks and shows "पढ़ना रोकें?" with हाँ / नहीं.
// On हाँ it calls `onConfirmLeave()` and then lets the navigation continue.
//
// Implementation: `useBlocker` from the router seam (lib/router.tsx on Next.js: in-app navigations
// wait, and a browser/hardware back "pop" is undone before the screen unmounts). Navigations to
// /checking/* and /result/* pass through, so finishing a reading is never blocked. Under a plain
// <MemoryRouter> in unit tests the hook only marks the guard active.
import { useEffect, useRef } from "react";
import { useBlocker } from "@/lib/router";
import { useBackGuardStore } from "./backGuardStore";
import { shouldGuardNavigation } from "./shellRules";

export interface BackGuardOptions {
  when: boolean;
  /** called after the parent confirms (e.g. send {"type":"cancel"} and release the mic) */
  onConfirmLeave: () => void;
}

export function useBackGuard({ when, onConfirmLeave }: BackGuardOptions): void {
  const setActive = useBackGuardStore((s) => s.setActive);
  const setPrompt = useBackGuardStore((s) => s.setPrompt);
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

  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    whenRef.current ? shouldGuardNavigation(currentLocation.pathname, nextLocation.pathname) : false,
  );
  useEffect(() => {
    if (blocker.state !== "blocked") return;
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
