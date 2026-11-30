"use client";
// Client root of every app route: TanStack Query + app state (mode, children, prefs, i18n, TTS)
// + the responsive shell. Loaded with next/dynamic({ ssr: false }) from app/(app)/layout.tsx, so
// nothing here (IndexedDB, speechSynthesis, localStorage, workers) ever runs on the server.
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { autoLoad } from "@/lib/browserAI";
import { createQueryClient } from "@/lib/queries";
import { AppProvider } from "@/state/AppProvider";
import { AppShell } from "./shell/AppShell";
import { BootSplash } from "./BootSplash";

export default function AppFrame({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient);
  // Re-open the in-browser models the parent enabled before (from the browser cache).
  useEffect(() => {
    autoLoad();
    // Load the server's voice model (Kokoro) now, so the first spoken message doesn't wait for it.
    void fetch("/api/tts?warm=1").catch(() => {});
  }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <AppProvider>
        <Suspense fallback={<BootSplash />}>
          <AppShell>{children}</AppShell>
        </Suspense>
      </AppProvider>
    </QueryClientProvider>
  );
}
