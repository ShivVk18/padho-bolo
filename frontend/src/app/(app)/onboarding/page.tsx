"use client";
import { RequireApp } from "@/components/app/shell/Guards";
import Onboarding from "@/components/app/screens/Onboarding";

export default function OnboardingPage() {
  return <RequireApp><Onboarding /></RequireApp>;
}
