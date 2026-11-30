"use client";
import { RequireApp } from "@/components/app/shell/Guards";
import Setup from "@/components/app/screens/Setup";

export default function SetupPage() {
  return <RequireApp needChild={false}><Setup /></RequireApp>;
}
