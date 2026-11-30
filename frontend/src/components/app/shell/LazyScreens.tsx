// Code-split screens (charts / landing are heavy). Suspense shows the owl splash meanwhile.
import { lazy, Suspense } from "react";
import { Splash } from "./Guards";

const Dashboard = lazy(() => import("@/components/app/screens/Dashboard"));
const DashboardAll = lazy(() => import("@/components/app/screens/DashboardAll"));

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
