"use client";
// Error boundary for every app screen (was the router's errorElement): the owl + "घर जाएँ".
import { RouteError } from "@/components/app/shell/RouteError";

export default function AppError({ error }: { error: Error & { digest?: string } }) {
  return <RouteError error={error} />;
}
