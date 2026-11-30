// Test-only: the app routes as a react-router table, mirroring app/(app)/** (contracts/routes.md).
// Unit/integration tests render it on a memory router; production routing is the Next.js App Router.
import type { ReactNode } from "react";
import { Navigate, Outlet, type RouteObject } from "react-router-dom";
import Landing from "@/components/marketing/Landing";
import { AppShell } from "@/components/app/shell/AppShell";
import { IndexRedirect, LandingOrDemo, RequireApp } from "@/components/app/shell/Guards";
import { LazyDashboard, LazyDashboardAll } from "@/components/app/shell/LazyScreens";
import { ReadNext, ResultLegacy } from "@/components/app/shell/Legacy";
import { RouteError } from "@/components/app/shell/RouteError";
import Checking from "@/components/app/screens/Checking";
import Children from "@/components/app/screens/Children";
import Home from "@/components/app/screens/Home";
import NotFound from "@/components/app/screens/NotFound";
import Practice from "@/components/app/screens/Practice";
import Read from "@/components/app/screens/Read";
import Result from "@/components/app/screens/Result";
import Settings from "@/components/app/screens/Settings";
import Setup from "@/components/app/screens/Setup";
import Welcome from "@/components/app/screens/Welcome";
import Onboarding from "@/components/app/screens/Onboarding";
import { LoginPage, RegisterPage } from "@/components/app/screens/Account";

const errorElement = <RouteError />;

/** Wraps a screen with the consent / child guard and its own error boundary. */
function screen(path: string, element: ReactNode, opts: { needChild?: boolean; guard?: boolean } = {}): RouteObject {
  const { needChild = true, guard = true } = opts;
  return {
    path,
    element: guard ? <RequireApp needChild={needChild}>{element}</RequireApp> : element,
    errorElement,
  };
}

export const routes: RouteObject[] = [
  {
    element: (
      <AppShell>
        <Outlet />
      </AppShell>
    ),
    errorElement,
    children: [
      // `/` is the landing page for everyone (own marketing layout: the AppShell renders it bare).
      { index: true, element: <LandingOrDemo landing={<Landing />} />, errorElement },
      // `/start`: smart entry into the app — no consent → /welcome; no child → /setup; else /home.
      { path: "start", element: <IndexRedirect />, errorElement },
      { path: "register", element: <RegisterPage />, errorElement },
      { path: "login", element: <LoginPage />, errorElement },
      screen("welcome", <Welcome />, { guard: false }),
      screen("onboarding", <Onboarding />),
      screen("setup", <Setup />, { needChild: false }),
      screen("children", <Children />, { needChild: false }),
      screen("home", <Home />),
      screen("read/:passageId", <Read />),
      screen("checking/:sessionId", <Checking />),
      screen("result/:attemptId", <Result />),
      screen("practice", <Practice />),
      screen("dashboard", <LazyDashboard />),
      screen("dashboard/all", <LazyDashboardAll />, { needChild: false }),
      screen("settings", <Settings />, { needChild: false }),
      { path: "about", element: <Navigate to="/" replace />, errorElement }, // old links keep working
      // legacy v2 paths (no ids) — bridges, so older links / pages never dead-end
      screen("read", <ReadNext />),
      screen("checking", <Checking />),
      screen("result", <ResultLegacy />),
      { path: "progress", element: <Navigate to="/dashboard" replace /> },
      { path: "consent", element: <Navigate to="/welcome" replace /> },
      { path: "*", element: <NotFound />, errorElement },
    ],
  },
];

