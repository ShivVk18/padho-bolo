import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { Owl } from "@/components/decor";
import { useI18n } from "@/i18n";
import { useApp } from "@/state/context";

/** Owl while the first health check / children list is pending (≤ a few seconds). */
export function Splash() {
  const { t } = useI18n();
  return (
    <div className="flex flex-1 items-center justify-center py-16" role="status" aria-label={t("loading")} data-testid="splash">
      <Owl mood="idle" size={140} />
    </div>
  );
}

/** `/`: no consent → /welcome; no child → /setup; else /home (always replace). */
export function IndexRedirect() {
  const { mode, prefs, demo, children, child } = useApp();
  if (mode === "checking") return <Splash />;
  if (!demo && !prefs.consent) return <Navigate to="/welcome" replace />;
  if (children === null) return <Splash />;
  if (!child) return <Navigate to="/setup" replace />;
  return <Navigate to="/home" replace />;
}

/** Route guard: consent first (except demo), then (optionally) a selected child. */
export function RequireApp({ children: content, needChild = true }: { children: ReactNode; needChild?: boolean }) {
  const { mode, prefs, demo, children, child } = useApp();
  if (mode === "checking" && children === null) return <Splash />;
  if (!demo && !prefs.consent) return <Navigate to="/welcome" replace />;
  if (!needChild) return <>{content}</>;
  if (children === null) return <Splash />;
  if (!child) return <Navigate to="/setup" replace />;
  return <>{content}</>;
}
