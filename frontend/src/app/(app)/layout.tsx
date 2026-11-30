"use client";
// App routes are client-rendered: their data lives in IndexedDB or the FastAPI backend.
import dynamic from "next/dynamic";
import { BootSplash } from "@/components/app/BootSplash";

const AppFrame = dynamic(() => import("@/components/app/AppFrame"), { ssr: false, loading: () => <BootSplash /> });

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppFrame>{children}</AppFrame>;
}
