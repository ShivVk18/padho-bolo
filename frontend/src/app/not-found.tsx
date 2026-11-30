"use client";
// Friendly 404 inside the app shell: owl + one big spoken "घर जाएँ" → /home.
import dynamic from "next/dynamic";
import { BootSplash } from "@/components/app/BootSplash";

const AppFrame = dynamic(() => import("@/components/app/AppFrame"), { ssr: false, loading: () => <BootSplash /> });
const NotFound = dynamic(() => import("@/components/app/screens/NotFound"), { ssr: false });

export default function NotFoundPage() {
  return (
    <AppFrame>
      <NotFound />
    </AppFrame>
  );
}
