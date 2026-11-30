"use client";
import { RequireApp } from "@/components/app/shell/Guards";
import Home from "@/components/app/screens/Home";

export default function HomePage() {
  return <RequireApp><Home /></RequireApp>;
}
