// React Router v7 data router implementing contracts/routes.md.
import type { ReactNode } from "react";
import { createBrowserRouter, Navigate, type RouteObject } from "react-router-dom";
import { AppShell } from "@/components/shell/AppShell";
import { IndexRedirect, RequireApp } from "@/components/shell/Guards";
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
      { index: true, element: <IndexRedirect />, errorElement },
      screen("welcome", <Welcome />, { guard: false }),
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
      screen("about", <LazyLanding />, { guard: false }),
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
