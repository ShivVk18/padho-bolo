"use client";
import { RequireApp } from "@/components/app/shell/Guards";
import Children from "@/components/app/screens/Children";

export default function ChildrenPage() {
  return <RequireApp needChild={false}><Children /></RequireApp>;
}
