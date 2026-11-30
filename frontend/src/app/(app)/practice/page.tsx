"use client";
import { RequireApp } from "@/components/app/shell/Guards";
import Practice from "@/components/app/screens/Practice";

export default function PracticePage() {
  return <RequireApp><Practice /></RequireApp>;
}
