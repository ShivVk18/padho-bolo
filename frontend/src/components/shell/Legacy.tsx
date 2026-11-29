// Bridges for v2 paths without ids, so nothing is a dead end while pages move to the v3 routes.
import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { qk } from "@/lib/queryKeys";
import { useApp } from "@/state/context";
import { Splash } from "./Guards";
import { ErrorState } from "./QueryState";

/** `/read` → fetch the next passage for the selected child → `/read/:id` (replace). */
export function ReadNext() {
  const { child, backend } = useApp();
  const navigate = useNavigate();
  const [error, setError] = useState<unknown>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!child) return;
    let alive = true;
    backend
      .nextPassage(child)
      .then((p) => alive && navigate(`/read/${p.id}`, { replace: true, state: { passage: p } }))
      .catch((e: unknown) => alive && setError(e));
    return () => {
      alive = false;
    };
  }, [child, backend, navigate, tries]);
  if (!child) return <Navigate to="/home" replace />;
  if (error !== null)
    return (
      <ErrorState
        error={error}
        onRetry={() => {
          setError(null);
          setTries((n) => n + 1);
        }}
      />
    );
  return <Splash />;
}

/** `/result` → the in-memory result (v2 flow) at `/result/:attemptId`, else home. */
export function ResultLegacy() {
  const { result, backend } = useApp();
  const qc = useQueryClient();
  if (!result) return <Navigate to="/home" replace />;
  const n = result.attempt_id;
  const id = backend.kind === "local" ? `local-${n}` : backend.kind === "demo" ? "demo-1" : String(n);
  qc.setQueryData(qk.attempt(id), result);
  return <Navigate to={`/result/${id}`} replace />;
}
