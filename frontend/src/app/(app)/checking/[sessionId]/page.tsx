"use client";
import { RequireApp } from "@/components/app/shell/Guards";
import Checking from "@/components/app/screens/Checking";

export default function CheckingSessionidPage() {
  return <RequireApp><Checking /></RequireApp>;
}
