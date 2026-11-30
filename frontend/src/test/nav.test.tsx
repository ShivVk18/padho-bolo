// A1 navigation & shell: route guards, back button, refresh-safe result, offline switch, bottom nav, 404, back guard.
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router-dom";
import type { AttemptDetail, Child, Progress } from "@contracts/types";
import { AppShell } from "@/components/app/shell/AppShell";
import { RouteError as ErrorBoundaryProbe } from "@/components/app/shell/RouteError";
import { useBackGuard } from "@/components/app/shell/useBackGuard";
import { CHILDREN_CACHE_KEY, savePrefs, DEFAULT_PREFS } from "@/lib/prefs";
import { AppProvider } from "@/state/AppProvider";
import { useAuth } from "@/lib/auth";
import { useApp } from "@/state/context";
import { testHealth } from "./fixtures";
import { controlledPoll, fixedPoll, renderApp, testQueryClient } from "./renderApp";

const riya: Child = { id: 7, name: "रिया", grade: 2, avatar: "lion", reading_language: "hi", created_at: "2026-11-28T00:00:00Z" };
const online = { kind: "ok", health: testHealth() } as const;

function consent(childId?: number) {
  savePrefs({ ...DEFAULT_PREFS, consent: true, childId: childId ? { server: childId } : {} });
  // v4: a logged-in parent (the server requires one)
  useAuth.getState().setAuth("test-token", { id: 1, name: "माँ", login: "parent@example.org", created_at: "2026-11-28T00:00:00Z" });
}
function cacheChildren(list: Child[]) {
  window.localStorage.setItem(CHILDREN_CACHE_KEY, JSON.stringify(list));
}

const detail: AttemptDetail = {
  attempt_id: 42,
  child_id: 7,
  passage_id: 3,
  started_at: "2026-11-28T10:00:00Z",
  passage_text: "सोनू बाज़ार गया",
  grade: 2,
  language: "hi",
  transcript: "सोनू बाज़ार गया",
  word_results: [
    { word: "सोनू", status: "correct", heard: "सोनू" },
    { word: "बाज़ार", status: "check", heard: "बाजर" },
    { word: "गया", status: "correct", heard: "गया" },
  ],
  insertions: 0,
  correct: 2,
  total: 3,
  cwpm: 37,
  accuracy: 0.667,
  duration_sec: 4,
  long_pauses: [],
  difficult_words: ["बाज़ार"],
  band: "yellow",
  change_vs_last: null,
  feedback_text_hi: "आज रिया ने 37 शब्द प्रति मिनट सही पढ़े।",
  feedback_text_en: "Today Riya read 37 words correctly per minute.",
  feedback_source: "template",
  level: 1,
  level_change: null,
};

const progress: Progress = { language: "hi", attempts: [], weekly_summary_hi: "", weekly_summary_en: "", streak_days: 0, best_cwpm: 0 };

function mockServer(routes: Record<string, unknown>) {
  const fetchMock = vi.fn(async (url: string) => {
    const path = String(url).replace(/^\/api/, "").split("?")[0];
    if (path in routes) return new Response(JSON.stringify(routes[path]), { status: 200 });
    return new Response(JSON.stringify({ error: { code: "not_found", message_hi: "", message_en: "" } }), { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, "", "/");
});
afterEach(() => vi.unstubAllGlobals());

describe("route guards", () => {
  it("/ is the landing page for everyone: no sidebar, top bar or bottom nav", async () => {
    consent(7);
    cacheChildren([riya]);
    const { router } = renderApp("/");
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent(/reading coach/i);
    expect(router.state.location.pathname).toBe("/");
    for (const id of ["sidebar", "icon-rail", "top-bar", "bottom-nav"]) expect(screen.queryByTestId(id)).toBeNull();
  });

  it("/about redirects to the landing page", async () => {
    const { router } = renderApp("/about");
    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  });

  it("/start → /welcome without consent", async () => {
    const { router } = renderApp("/start");
    await waitFor(() => expect(router.state.location.pathname).toBe("/welcome"));
    expect(screen.getByTestId("welcome")).toBeInTheDocument();
  });

  it("/start → /setup with consent but no child", async () => {
    consent();
    const { router } = renderApp("/start");
    await waitFor(() => expect(router.state.location.pathname).toBe("/setup"));
  });

  it("/start → /home with consent and a child (offline: cached server children)", async () => {
    consent(7);
    cacheChildren([riya]);
    const { router } = renderApp("/start");
    await waitFor(() => expect(router.state.location.pathname).toBe("/home"));
    // redirects use replace: nothing to go back to
    expect(router.state.historyAction).toBe("REPLACE");
  });

  it("guards deep links: /practice without consent → /welcome", async () => {
    const { router } = renderApp("/practice");
    await waitFor(() => expect(router.state.location.pathname).toBe("/welcome"));
  });

  it("legacy /progress → /dashboard and /consent → /welcome", async () => {
    consent(7);
    cacheChildren([riya]);
    const a = renderApp("/progress");
    await waitFor(() => expect(a.router.state.location.pathname).toBe("/dashboard"));
    a.unmount();
    window.localStorage.clear();
    const b = renderApp("/consent");
    await waitFor(() => expect(b.router.state.location.pathname).toBe("/welcome"));
  });
});

describe("top-bar back button", () => {
  beforeEach(() => {
    consent(7);
    cacheChildren([riya]);
  });

  it("goes to the logical parent when there is no in-app history", async () => {
    window.history.replaceState({ idx: 0 }, "", "/");
    const { router } = renderApp("/dashboard/all");
    await userEvent.click(await screen.findByRole("button", { name: "पीछे जाएँ" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard"));
    await userEvent.click(await screen.findByRole("button", { name: "पीछे जाएँ" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/home"));
  });

  it("uses history (navigate -1) when there is in-app history", async () => {
    const { router } = renderApp("/home");
    await screen.findByTestId("bottom-nav");
    await act(() => router.navigate("/settings"));
    window.history.replaceState({ idx: 1 }, "", "/");
    await userEvent.click(await screen.findByRole("button", { name: "पीछे जाएँ" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/home"));
    expect(router.state.historyAction).toBe("POP");
  });
});

describe("refresh-safe result", () => {
  it("loads /result/:id from backend.getAttempt after a refresh", async () => {
    consent(7);
    const fetchMock = mockServer({ "/children": [riya], "/attempts/42": detail, "/children/7/progress": progress });
    const { router } = renderApp("/result/42", { poll: fixedPoll(online) });
    expect(await screen.findByTestId("cwpm-circle")).toHaveTextContent("37");
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith("/attempts/42"))).toBe(true);
    expect(router.state.location.pathname).toBe("/result/42");
    expect(screen.getByTestId("bottom-nav")).toBeInTheDocument();
    // difficult words → practice link
    expect(screen.getByRole("link", { name: /मुश्किल शब्दों का अभ्यास/ })).toHaveAttribute("href", "/practice");
  });

  it("shows a spoken error with a retry button when the attempt cannot load", async () => {
    consent(7);
    mockServer({ "/children": [riya] });
    renderApp("/result/999", { poll: fixedPoll(online) });
    expect(await screen.findByTestId("error-state")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /फिर कोशिश करें/ })).toBeInTheDocument();
  });
});

describe("connection status + offline switch", () => {
  function Probe() {
    const { connection, backend, mode } = useApp();
    return <p data-testid="probe">{`${connection}|${backend.kind}|${mode}`}</p>;
  }

  it("health unreachable → offline + local engine; back online → syncPending, then server", async () => {
    consent(7);
    cacheChildren([riya]);
    mockServer({ "/children": [riya] });
    const { poll, emit } = controlledPoll();
    const sync = vi.fn(async () => ({ synced: 1 }));
    const qc = testQueryClient();
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    const router = createMemoryRouter([{ path: "*", element: <Probe /> }]);
    render(
      <QueryClientProvider client={qc}>
        <AppProvider pollHealthFn={poll as never} syncFn={sync}>
          <RouterProvider router={router} />
        </AppProvider>
      </QueryClientProvider>,
    );
    act(() => emit({ kind: "unreachable" }));
    expect(screen.getByTestId("probe")).toHaveTextContent("offline|local|browser");
    expect(sync).not.toHaveBeenCalled();

    act(() => emit({ kind: "ok", health: testHealth({ whisper: "loading", status: "degraded" }) }));
    // server up but Whisper loading: still usable, reading falls back to the phone
    expect(screen.getByTestId("probe")).toHaveTextContent("starting|local|browser");
    await waitFor(() => expect(sync).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(invalidate).toHaveBeenCalled());

    act(() => emit(online));
    expect(screen.getByTestId("probe")).toHaveTextContent("online|server|server");
    expect(sync).toHaveBeenCalledTimes(1);

    act(() => emit({ kind: "unreachable" }));
    act(() => emit(online));
    await waitFor(() => expect(sync).toHaveBeenCalledTimes(2));
  });

  it("offline keeps the same (cached) children and shows the grey pill", async () => {
    consent(7);
    cacheChildren([riya, { ...riya, id: 8, name: "अमन", avatar: "cat" }]);
    renderApp("/children");
    expect(await screen.findByTestId("child-card-7")).toHaveTextContent("रिया");
    expect(screen.getByTestId("child-card-8")).toHaveTextContent("अमन");
    expect(screen.getByTestId("connection-pill")).toHaveAttribute("data-connection", "offline");
    expect(screen.getByTestId("child-card-7")).toHaveAttribute("aria-pressed", "true");
  });

  it("online pill is green 'जुड़ा है' and the server list is cached", async () => {
    consent(7);
    mockServer({ "/children": [riya] });
    renderApp("/children", { poll: fixedPoll(online) });
    expect(await screen.findByTestId("child-card-7")).toBeInTheDocument();
    expect(screen.getByTestId("connection-pill")).toHaveTextContent("जुड़ा है");
    expect(JSON.parse(window.localStorage.getItem(CHILDREN_CACHE_KEY) ?? "[]")).toEqual([riya]);
  });
});

describe("children screen", () => {
  it("asks before removing a child, then removes it", async () => {
    consent(7);
    cacheChildren([riya, { ...riya, id: 8, name: "अमन", avatar: "cat" }]);
    renderApp("/children");
    await userEvent.click(await screen.findByRole("button", { name: "अमन को हटाएँ" }));
    expect(screen.getByRole("alertdialog")).toHaveTextContent("क्या अमन को हटाना है?");
    await userEvent.click(screen.getByRole("button", { name: /नहीं/ }));
    expect(screen.getByTestId("child-card-8")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "अमन को हटाएँ" }));
    await userEvent.click(screen.getByRole("button", { name: /हाँ, हटाएँ/ }));
    await waitFor(() => expect(screen.queryByTestId("child-card-8")).toBeNull());
  });

  it("choosing a child selects it and goes home", async () => {
    consent(7);
    cacheChildren([riya, { ...riya, id: 8, name: "अमन", avatar: "cat" }]);
    const { router } = renderApp("/children");
    await userEvent.click(await screen.findByRole("button", { name: "अमन को चुनें" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/home"));
    expect(JSON.parse(window.localStorage.getItem("padho-bolo:prefs")!).childId.server).toBe(8);
  });
});

describe("bottom nav", () => {
  beforeEach(() => {
    consent(7);
    cacheChildren([riya]);
  });

  it("is hidden on /read and shown on /practice with the active tab", async () => {
    const a = renderApp("/read/201");
    await screen.findByTestId("top-bar");
    expect(screen.queryByTestId("bottom-nav")).toBeNull();
    a.unmount();
    renderApp("/practice");
    const nav = await screen.findByTestId("bottom-nav");
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "अभ्यास" })).toHaveAttribute("aria-current", "page");
    for (const label of ["घर", "प्रगति", "सेटिंग"]) expect(screen.getByRole("link", { name: label })).toBeInTheDocument();
  });
});

describe("404 and errors", () => {
  it("unknown path → friendly 404 → घर जाएँ → /home", async () => {
    consent(7);
    cacheChildren([riya]);
    const { router } = renderApp("/this/does/not/exist");
    expect(await screen.findByTestId("not-found")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /घर जाएँ/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/home"));
  });

  it("a crashing screen shows the owl error boundary, not a blank page", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    function Boom(): never {
      throw new Error("boom");
    }
    const router = createMemoryRouter(
      [{ element: (
            <AppShell>
              <Outlet />
            </AppShell>
          ), children: [{ path: "/x", element: <Boom />, errorElement: <ErrorBoundaryProbe /> }] }],
      { initialEntries: ["/x"] },
    );
    render(
      <QueryClientProvider client={testQueryClient()}>
        <AppProvider pollHealthFn={fixedPoll({ kind: "unreachable" }) as never} syncFn={async () => ({ synced: 0 })}>
          <RouterProvider router={router} />
        </AppProvider>
      </QueryClientProvider>,
    );
    expect(await screen.findByTestId("route-error")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /घर जाएँ/ })).toBeInTheDocument();
  });
});


describe("useBackGuard", () => {
  function Reading({ onLeave }: { onLeave: () => void }) {
    useBackGuard({ when: true, onConfirmLeave: onLeave });
    return <h1>reading</h1>;
  }

  function setup() {
    consent(7);
    cacheChildren([riya]);
    const onLeave = vi.fn();
    const router = createMemoryRouter(
      [
        {
          element: (
            <AppShell>
              <Outlet />
            </AppShell>
          ),
          children: [
            { path: "/home", element: <p>HOME</p> },
            { path: "/read/:id", element: <Reading onLeave={onLeave} /> },
            { path: "/checking/:id", element: <p>CHECKING</p> },
          ],
        },
      ],
      { initialEntries: ["/home", "/read/1"], initialIndex: 1 },
    );
    render(
      <QueryClientProvider client={testQueryClient()}>
        <AppProvider pollHealthFn={fixedPoll({ kind: "unreachable" }) as never} syncFn={async () => ({ synced: 0 })}>
          <RouterProvider router={router} />
        </AppProvider>
      </QueryClientProvider>,
    );
    return { router, onLeave };
  }

  it("intercepts browser/hardware back while recording: नहीं stays, हाँ leaves", async () => {
    const { router, onLeave } = setup();
    await screen.findByText("reading");
    await act(() => router.navigate(-1));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("पढ़ना रोकें?");
    await userEvent.click(screen.getByRole("button", { name: /नहीं/ }));
    expect(router.state.location.pathname).toBe("/read/1");
    expect(onLeave).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "पीछे जाएँ" }));
    await userEvent.click(await screen.findByRole("button", { name: /हाँ/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/home"));
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it("lets the reading move on to /checking", async () => {
    const { router } = setup();
    await screen.findByText("reading");
    await act(() => router.navigate("/checking/abc", { replace: true }));
    expect(router.state.location.pathname).toBe("/checking/abc");
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});
