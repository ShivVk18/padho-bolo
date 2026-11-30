"use client";
import { RequireApp } from "@/components/app/shell/Guards";
import { ReadNext } from "@/components/app/shell/Legacy";

export default function ReadPage() {
  return <RequireApp><ReadNext /></RequireApp>;
}
