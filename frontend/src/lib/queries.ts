// Typed TanStack Query hooks on top of the `backend` engines and the `api` client (contracts/ownership.md).
// Keys come from ./queryKeys (qk). Engine-aware hooks (progress, passage, attempt) work offline via the
// local engine; server-only hooks (practice, level, dashboard, overview) are disabled while the server
// is unreachable — check `query.fetchStatus === "idle" && query.isPending` or use `useServerReachable()`.
import { localDashboard, localOverview } from "./localDashboard";
import { QueryClient, useQuery, type UseQueryResult } from "@tanstack/react-query";
import type { AssessResult, Child, DashboardData, LevelInfo, Overview, Passage, PracticeList, Progress } from "@contracts/types";
import { api, ApiClientError } from "./api";
import { serverReachable } from "./mode";
import { qk } from "./queryKeys";
import { readingLangOf } from "./service";
import { useApp } from "@/state/context";

/** Don't retry what will not change (4xx); do retry network errors / 5xx with backoff. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= 3) return false;
  if (error instanceof ApiClientError) {
    if (error.isNetwork) return true;
    if (error.status === 408 || error.status === 429 || error.status >= 500) return true;
    return false;
  }
  if (error instanceof Error && /not_found/.test(error.message)) return false;
  return true;
}

export const retryDelay = (attempt: number) => Math.min(800 * 2 ** attempt, 8000);

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: shouldRetry,
        retryDelay,
        staleTime: 30_000,
        gcTime: 10 * 60_000,
        refetchOnWindowFocus: false,
        // The local (IndexedDB) and demo engines work without a network.
        networkMode: "always",
      },
      mutations: { networkMode: "always", retry: false },
    },
  });
}

export function useServerReachable(): boolean {
  const { health, demo } = useApp();
  return !demo && serverReachable(health);
}

/** Result screen: refresh-safe attempt by route id ("123" | "local-7" | "demo-1"). */
export function useAttempt(attemptId: string | undefined): UseQueryResult<AssessResult & { passage_text?: string }> {
  const { backend } = useApp();
  return useQuery({
    queryKey: qk.attempt(attemptId ?? ""),
    queryFn: () => backend.getAttempt(attemptId!),
    enabled: !!attemptId,
    staleTime: Infinity,
  });
}

/** The story the child will read next (Home hero, practice suggestion, sidebar "read"). Engine-aware;
 *  cached so the previewed story is the one that opens. Invalidated after every attempt. */
export function nextPassageOptions(backend: ReturnType<typeof useApp>["backend"], child: Child) {
  return {
    queryKey: [...qk.passageNext(child.id, readingLangOf(child)), backend.kind] as readonly unknown[],
    queryFn: () => backend.nextPassage(child),
    staleTime: 10 * 60_000,
  };
}

export function useNextPassage(child: Child | null): UseQueryResult<Passage> {
  const { backend } = useApp();
  const opts = child
    ? nextPassageOptions(backend, child)
    : { queryKey: ["passage-next", "none"] as readonly unknown[], queryFn: (): Promise<Passage> => Promise.reject(new Error("no child")), staleTime: 0 };
  return useQuery({ ...opts, enabled: !!child });
}

/** Read screen: passage by id (server, bundled offline, or demo). */
export function usePassage(passageId: string | number | undefined): UseQueryResult<Passage> {
  const { backend } = useApp();
  return useQuery({
    queryKey: qk.passage(passageId ?? ""),
    queryFn: () => backend.getPassage(passageId!),
    enabled: passageId !== undefined && passageId !== "",
    staleTime: Infinity,
  });
}

export function useProgress(child: Child | null): UseQueryResult<Progress> {
  const { backend } = useApp();
  const lang = readingLangOf(child);
  return useQuery({
    queryKey: qk.progress(child?.id ?? 0, lang),
    queryFn: () => backend.progress(child!),
    enabled: !!child,
  });
}

function useServerQuery<T>(key: readonly unknown[], fn: () => Promise<T>, enabled: boolean): UseQueryResult<T> {
  const reachable = useServerReachable();
  return useQuery({ queryKey: key, queryFn: fn, enabled: enabled && reachable });
}

export function usePracticeWords(child: Child | null): UseQueryResult<PracticeList> {
  const lang = readingLangOf(child);
  return useServerQuery(qk.practice(child?.id ?? 0, lang), () => api.practiceWords(child!.id, lang), !!child);
}

export function useLevel(child: Child | null): UseQueryResult<LevelInfo> {
  const lang = readingLangOf(child);
  return useServerQuery(qk.level(child?.id ?? 0, lang), () => api.level(child!.id, lang), !!child);
}

export function useDashboard(child: Child | null): UseQueryResult<DashboardData> {
  const lang = readingLangOf(child);
  return useServerQuery(qk.dashboard(child?.id ?? 0, lang), () => api.dashboard(child!.id, lang), !!child);
}

export function useOverview(): UseQueryResult<Overview> {
  return useServerQuery(qk.overview, () => api.overview(), true);
}

/** Dashboard computed on this device (lib/localDashboard.ts); refreshed every time the screen opens. */
export function useLocalDashboard(child: Child | null): UseQueryResult<DashboardData> {
  const lang = readingLangOf(child);
  return useQuery({
    queryKey: [...qk.dashboard(child?.id ?? 0, lang), "local"],
    queryFn: () => localDashboard(child!, lang),
    enabled: !!child,
    staleTime: 0,
  });
}

/** All children on this device. */
export function useLocalOverview(children: Child[] | null, enabled: boolean): UseQueryResult<Overview> {
  return useQuery({
    queryKey: [...qk.overview, "local", (children ?? []).map((c) => c.id).join(",")],
    queryFn: () => localOverview(children ?? []),
    enabled: enabled && !!children,
    staleTime: 0,
  });
}
