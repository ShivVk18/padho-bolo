"use client";
import { RequireApp } from "@/components/app/shell/Guards";
import Settings from "@/components/app/screens/Settings";

export default function SettingsPage() {
  return <RequireApp needChild={false}><Settings /></RequireApp>;
}
