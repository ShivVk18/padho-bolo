import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { isDemoUrl } from "@/lib/mode";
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

/** v4: a parent must be logged in to use the server. Offline (no server) the app still works on this
 *  device without an account; demo needs nothing. */
function needsLogin(demo: boolean, connection: string, token: string | null, required = false): boolean {
  if (demo) return false;
  return required || (connection !== "offline" && !token);
}

/** `/start`: not logged in → /register; no consent → /welcome; no child → /setup; else /home (replace). */
export function IndexRedirect() {
  const { mode, prefs, demo, children, child, connection } = useApp();
  const token = useAuth((s) => s.token);
  const required = useAuth((s) => s.required);
  if (mode === "checking") return <Splash />;
  if (needsLogin(demo, connection, token, required)) return <Navigate to="/register" replace />;
  if (!demo && !prefs.consent) return <Navigate to="/welcome" replace />;
  if (children === null) return <Splash />;
  if (!child) return <Navigate to="/setup" replace />;
  return <Navigate to="/home" replace />;
}

/** Route guard: consent first (except demo), then (optionally) a selected child. */
export function RequireApp({ children: content, needChild = true }: { children: ReactNode; needChild?: boolean }) {
  const { mode, prefs, demo, children, child, connection } = useApp();
  const token = useAuth((s) => s.token);
  const required = useAuth((s) => s.required);
  const { pathname, search } = useLocation();
  if (mode === "checking" && children === null) return <Splash />;
  if (needsLogin(demo, connection, token, required)) return <Navigate to="/login" replace state={{ next: pathname + search }} />;
  if (!demo && !prefs.consent) return <Navigate to="/welcome" replace />;
  if (!needChild) return <>{content}</>;
  if (children === null) return <Splash />;
  if (!child) return <Navigate to="/setup" replace />;
  return <>{content}</>;
}

/** `/`: the landing page — except old demo links (`/?demo=1`), which go straight into the app demo. */
export function LandingOrDemo({ landing }: { landing: ReactNode }) {
  const { search } = useLocation();
  if (isDemoUrl(search)) return <Navigate to={`/home${search}`} replace />;
  return <>{landing}</>;
}
