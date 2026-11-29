import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { nextPassageOptions } from "@/lib/queries";
import { useApp } from "@/state/context";

/** Starts the next story → /read/:id. Reuses the cached "next passage" (the one previewed on Home). */
export function useStartStory(): { start: () => void; busy: boolean; failed: boolean } {
  const { child, backend } = useApp();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const start = useCallback(() => {
    if (!child || busy) return;
    setBusy(true);
    setFailed(false);
    queryClient
      .fetchQuery(nextPassageOptions(backend, child))
      .then((p) => navigate(`/read/${p.id}`))
      .catch(() => setFailed(true))
      .finally(() => setBusy(false));
  }, [child, backend, busy, navigate, queryClient]);
  return { start, busy, failed };
}
