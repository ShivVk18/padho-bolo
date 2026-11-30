"use client";
import { RequireApp } from "@/components/app/shell/Guards";
import { ResultLegacy } from "@/components/app/shell/Legacy";

export default function ResultPage() {
  return <RequireApp><ResultLegacy /></RequireApp>;
}
