// React Router v7 data router implementing contracts/routes.md.
import type { ReactNode } from "react";
import { createBrowserRouter, Navigate, type RouteObject } from "react-router-dom";
import { AppShell } from "@/components/shell/AppShell";
import { IndexRedirect, LandingOrDemo, RequireApp } from "@/components/shell/Guards";
import { LazyDashboard, LazyDashboardAll, LazyLanding } from "@/components/shell/LazyScreens";
import { ReadNext, ResultLegacy } from "@/components/shell/Legacy";
import { RouteError } from "@/components/shell/RouteError";
import Checking from "@/pages/Checking";
import Children from "@/pages/Children";
import Home from "@/pages/Home";
import NotFound from "@/pages/NotFound";
import Practice from "@/pages/Practice";
import Read from "@/pages/Read";
import Result from "@/pages/Result";
import Settings from "@/pages/Settings";
import Setup from "@/pages/Setup";
import Welcome from "@/pages/Welcome";
import Onboarding from "@/pages/Onboarding";
import { LoginPage, RegisterPage } from "@/pages/Account";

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
    element: <AppShell />,
    errorElement,
    children: [
      // `/` is the landing page for everyone (own marketing layout: the AppShell renders it bare).
      { index: true, element: <LandingOrDemo landing={<LazyLanding />} />, errorElement },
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

export const basename = import.meta.env.BASE_URL.replace(/\/$/, "") || "/";

export function createAppRouter() {
  return createBrowserRouter(routes, { basename });
}
