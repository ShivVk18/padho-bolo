"use client";
import { RequireApp } from "@/components/app/shell/Guards";
import Dashboard from "@/components/app/screens/Dashboard";

export default function DashboardPage() {
  return <RequireApp><Dashboard /></RequireApp>;
}
