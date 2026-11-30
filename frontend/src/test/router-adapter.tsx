// Vitest alias target for "@/lib/router": the same API on plain react-router, so screen and shell
// tests keep driving the app through an in-memory router (see vitest.config.mts).
import { useContext } from "react";
import { UNSAFE_DataRouterContext, useBlocker as rrUseBlocker, type BlockerFunction } from "react-router-dom";
import { hasInAppHistory } from "@/components/app/shell/shellRules";

export { Link, NavLink, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
export type { NavigateFunction, Location } from "react-router-dom";

const UNBLOCKED = { state: "unblocked" as const };

/** react-router's blocker inside a data router; a no-op under a plain <MemoryRouter>. */
export function useBlocker(fn: BlockerFunction) {
  const inDataRouter = useContext(UNSAFE_DataRouterContext) !== null;
  return inDataRouter ? rrUseBlocker(fn) : UNBLOCKED;
}

export function canGoBack(): boolean {
  return hasInAppHistory();
}

export function NavigationTracker() {
  return null;
}
