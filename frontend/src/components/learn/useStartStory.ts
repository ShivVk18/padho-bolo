import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "@/state/context";

/** Starts the next story: backend.nextPassage(child) → /read/:id (contracts/ownership.md). */
export function useStartStory(): { start: () => void; busy: boolean; failed: boolean } {
  const { child, backend } = useApp();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const start = useCallback(() => {
    if (!child || busy) return;
    setBusy(true);
    setFailed(false);
    backend
      .nextPassage(child)
      .then((p) => navigate(`/read/${p.id}`))
      .catch(() => setFailed(true))
      .finally(() => setBusy(false));
  }, [child, backend, busy, navigate]);
  return { start, busy, failed };
}
