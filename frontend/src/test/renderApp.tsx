// Test helper (A1): the full app (providers + data router + shell) on an in-memory router.
import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import type { HealthState } from "@/lib/api";
import { routes } from "@/test/routes";
import { AppProvider } from "@/state/AppProvider";
import type { SyncFn } from "@/state/sync";

export type Poll = (cb: (s: HealthState) => void) => () => void;

/** A poll function that reports `state` once (or never, for "unknown"). */
export function fixedPoll(state: HealthState): Poll {
  return (cb) => {
    if (state.kind !== "unknown") cb(state);
    return () => {};
  };
}

/** A controllable poll: call `emit(state)` to simulate a health check result. */
export function controlledPoll(): { poll: Poll; emit: (s: HealthState) => void } {
  let listener: ((s: HealthState) => void) | null = null;
  const pending: HealthState[] = [];
  return {
    poll: (cb) => {
      listener = cb;
      pending.splice(0).forEach(cb);
      return () => {
        listener = null;
      };
    },
    emit: (s) => (listener ? listener(s) : pending.push(s)),
  };
}

export function testQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false, networkMode: "always" } } });
}

export function renderApp(
  path: string,
  opts: { poll?: Poll; sync?: SyncFn; queryClient?: QueryClient } = {},
) {
  const queryClient = opts.queryClient ?? testQueryClient();
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <AppProvider pollHealthFn={(opts.poll ?? fixedPoll({ kind: "unreachable" })) as never} syncFn={opts.sync ?? (async () => ({ synced: 0 }))}>
        <RouterProvider router={router} />
      </AppProvider>
    </QueryClientProvider>,
  );
  return { ...utils, router, queryClient };
}
