"use client";
import { RequireApp } from "@/components/app/shell/Guards";
import DashboardAll from "@/components/app/screens/DashboardAll";

export default function DashboardAllPage() {
  return <RequireApp needChild={false}><DashboardAll /></RequireApp>;
}
