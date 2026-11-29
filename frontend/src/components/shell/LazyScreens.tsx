// Code-split screens (charts / landing are heavy). Suspense shows the owl splash meanwhile.
import { lazy, Suspense } from "react";
import { Splash } from "./Guards";

const Landing = lazy(() => import("@/pages/landing/Landing"));
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const DashboardAll = lazy(() => import("@/pages/DashboardAll"));

export function LazyLanding() {
  return (
    <Suspense fallback={<Splash />}>
      <Landing />
    </Suspense>
  );
}

export function LazyDashboard() {
  return (
    <Suspense fallback={<Splash />}>
      <Dashboard />
    </Suspense>
  );
}

export function LazyDashboardAll() {
  return (
    <Suspense fallback={<Splash />}>
      <DashboardAll />
    </Suspense>
  );
}
