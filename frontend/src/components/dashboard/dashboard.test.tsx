import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { Child, DashboardData, OverviewChild } from "@contracts/types";
import { HealthRing } from "@/components/dashboard/HealthRing";
import { demoDashboard, demoOverview } from "@/components/dashboard/demoData";
import { HEALTH_COLOR, overallKey, sortFilterOverview } from "@/components/dashboard/format";
import { api } from "@/lib/api";
import { DEFAULT_PREFS } from "@/lib/prefs";
import { demoBackend } from "@/lib/service";
import { speaker } from "@/lib/tts";
import Dashboard from "@/components/app/screens/Dashboard";
import DashboardAll from "@/components/app/screens/DashboardAll";
import Settings from "@/components/app/screens/Settings";
import { AppContext, type AppState } from "@/state/context";
import { testHealth } from "@/test/fixtures";

// Recharts' ResponsiveContainer needs ResizeObserver (missing in jsdom).
if (!("ResizeObserver" in globalThis)) {
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

const child: Child = { id: 7, name: "रिया", grade: 2, avatar: "lion", reading_language: "hi", created_at: "2026-11-28T00:00:00Z" };

function state(over: Record<string, unknown> = {}): AppState {
  return {
    prefs: { ...DEFAULT_PREFS, consent: true },
    updatePrefs: () => {},
    mode: "server",
    connection: "online",
    health: { kind: "ok", health: testHealth() },
    demo: false,
    enterDemo: () => {},
    exitDemo: () => {},
    chooseBrowserFallback: () => {},
    backend: demoBackend,
    children: [child],
    child,
    addChild: async () => child,
    selectChild: vi.fn(),
    removeChild: async () => {},
    setReadingLanguage: async () => {},
    passage: null,
    loadPassage: async () => null,
    startAssess: () => {},
    assessing: null,
    result: null,
    setResult: () => {},
    deleteAll: vi.fn(async () => {}),
    user: null,
    logout: async () => {},
    hindiVoice: true,
    say: vi.fn(async () => {}),
    ...over,
  } as unknown as AppState;
}

function renderAt(path: string, s: AppState, element: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AppContext.Provider value={s}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path={path} element={element} />
            <Route path="/dashboard" element={path === "/dashboard" ? element : <p>DASHBOARD</p>} />
            <Route path="/practice" element={<p>PRACTICE</p>} />
            <Route path="/read/:id" element={<p>READ</p>} />
            <Route path="/result/:id" element={<p>RESULT</p>} />
            <Route path="/start" element={<p>ROOT</p>} />
          </Routes>
        </MemoryRouter>
      </AppContext.Provider>
    </QueryClientProvider>,
  );
}

function emptyData(): DashboardData {
  const d = demoDashboard("hi", "रिया");
  return {
    ...d,
    reading_health: { status: "growing", score: 0, summary_hi: "रिया ने अभी कोई कहानी नहीं पढ़ी।", summary_en: "x" },
    kpis: { latest_cwpm: null, avg_cwpm_7d: null, change_vs_prev_7d: null, accuracy_7d: null, streak_days: 0, total_attempts: 0, minutes_read_7d: 0, words_mastered: 0 },
    cwpm_trend: [],
    accuracy_trend: [],
    difficult_words: [],
    recent_attempts: [],
    activity_calendar: d.activity_calendar.map((x) => ({ ...x, attempts: 0 })),
  };
}

afterEach(() => vi.restoreAllMocks());

describe("HealthRing", () => {
  it.each([
    ["strong", "#22C55E"],
    ["growing", "#F59E0B"],
    ["needs_support", "#F4A7C0"],
  ] as const)("colours %s", (status, color) => {
    render(
      <AppContext.Provider value={state()}>
        <HealthRing score={55} status={status} />
      </AppContext.Provider>,
    );
    const ring = screen.getByTestId("health-ring");
    expect(ring).toHaveAttribute("data-status", status);
    expect(ring).toHaveAttribute("data-color", color);
    expect(HEALTH_COLOR[status]).toBe(color);
    expect(ring.getAttribute("aria-label")).toContain("55");
  });

  it("never says fail", () => {
    render(
      <AppContext.Provider value={state()}>
        <HealthRing score={12} status="needs_support" />
      </AppContext.Provider>,
    );
    expect(screen.getByTestId("health-ring").getAttribute("aria-label")).toContain("थोड़ी और मदद चाहिए");
  });
});

describe("Dashboard screen", () => {
  it("renders full data from the server", async () => {
    const data = demoDashboard("hi", "रिया");
    const spy = vi.spyOn(api, "dashboard").mockResolvedValue(data);
    const speak = vi.spyOn(speaker, "speak").mockResolvedValue();
    const s = state();
    renderAt("/dashboard", s, <Dashboard />);
    expect(await screen.findByTestId("dashboard")).toBeInTheDocument();
    expect(spy).toHaveBeenCalledWith(7, "hi");
    expect(screen.getByTestId("health-ring")).toHaveAttribute("data-status", "growing");
    expect(within(screen.getByTestId("kpi-latest")).getByText("44")).toBeInTheDocument();
    expect(within(screen.getByTestId("kpi-change")).getByText(/\+7/)).toBeInTheDocument();
    expect(within(screen.getByTestId("kpi-accuracy")).getByText("91%")).toBeInTheDocument();
    // accessible chart summaries + hidden tables
    expect(screen.getAllByRole("img", { name: /लक्ष्य 45 से 60/ }).length).toBe(1);
    expect(screen.getAllByRole("table").length).toBeGreaterThanOrEqual(4);
    expect(within(screen.getByTestId("calendar-grid")).getAllByTitle(/:/)).toHaveLength(35);
    // recent attempts link to results
    const links = within(screen.getByTestId("recent-attempts")).getAllByRole("link");
    expect(links[0]).toHaveAttribute("href", "/result/900");
    // summary is spoken on enter
    await waitFor(() => expect(s.say).toHaveBeenCalledWith(data.reading_health.summary_hi));
    // word chip → TTS in the reading language; practise → /practice
    await userEvent.click(within(screen.getByTestId("difficult-words")).getByRole("button", { name: /खिड़की/ }));
    expect(speak).toHaveBeenCalledWith("खिड़की", "hi");
    await userEvent.click(within(screen.getByTestId("difficult-words")).getByRole("button", { name: /अभ्यास करें/ }));
    expect(await screen.findByText("PRACTICE")).toBeInTheDocument();
  });

  it("shows the empty state and starts the first story", async () => {
    vi.spyOn(api, "dashboard").mockResolvedValue(emptyData());
    const backend = { ...demoBackend, nextPassage: vi.fn(async () => ({ id: 42, grade: 2 as const, language: "hi" as const, text: "x", source: "seed" as const, level: 1 as const })) };
    renderAt("/dashboard", state({ backend }), <Dashboard />);
    expect(await screen.findByTestId("dashboard-empty")).toBeInTheDocument();
    expect(screen.queryByTestId("chart-cwpm")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /पहली कहानी पढ़ें/ }));
    expect(await screen.findByText("READ")).toBeInTheDocument();
    expect(backend.nextPassage).toHaveBeenCalled();
  });

  it("shows a spoken error with retry", async () => {
    const spy = vi.spyOn(api, "dashboard").mockRejectedValue(new Error("x"));
    const s = state();
    renderAt("/dashboard", s, <Dashboard />);
    expect(await screen.findByTestId("dashboard-error", {}, { timeout: 4000 })).toBeInTheDocument();
    await waitFor(() => expect(s.say).toHaveBeenCalledWith(expect.stringContaining("फिर से कोशिश")));
    const before = spy.mock.calls.length;
    await userEvent.click(screen.getByRole("button", { name: /फिर कोशिश करें/ }));
    await waitFor(() => expect(spy.mock.calls.length).toBeGreaterThan(before));
  });

  it("offline: friendly note, no request", async () => {
    const spy = vi.spyOn(api, "dashboard");
    renderAt("/dashboard", state({ mode: "browser", connection: "offline", health: { kind: "unreachable" } }), <Dashboard />);
    expect(screen.getByTestId("dashboard-offline")).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();
  });

  it("demo: bundled sample data, no request", async () => {
    const spy = vi.spyOn(api, "dashboard");
    renderAt("/dashboard", state({ mode: "demo", demo: true, connection: "demo" }), <Dashboard />);
    expect(screen.getByTestId("dashboard")).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("Overview", () => {
  const rows: OverviewChild[] = demoOverview("hi").children;

  it("sorts and filters", () => {
    expect(sortFilterOverview(rows, "health", "all").map((r) => r.name)).toEqual(["सना", "रिया", "अमन", "करन"]);
    expect(sortFilterOverview(rows, "wpm", "all").map((r) => r.last_cwpm)).toEqual([44, 38, 22, null]);
    expect(sortFilterOverview(rows, "recent", "all")[0].name).toBe("रिया");
    expect(sortFilterOverview(rows, "name", "strong").map((r) => r.name)).toEqual(["अमन"]);
    expect(sortFilterOverview(rows, "name", "new").map((r) => r.name)).toEqual(["करन"]);
  });

  it("filters in the UI and opens a child's dashboard", async () => {
    vi.spyOn(api, "overview").mockResolvedValue({ children: rows });
    const s = state();
    renderAt("/dashboard/all", s, <DashboardAll />);
    expect(await screen.findAllByTestId("overview-row")).toHaveLength(4);
    await userEvent.click(screen.getByTestId("filter-needs_support"));
    const shown = screen.getAllByTestId("overview-row");
    expect(shown).toHaveLength(1);
    await userEvent.click(shown[0]);
    expect((s as unknown as { selectChild: ReturnType<typeof vi.fn> }).selectChild).toHaveBeenCalledWith(3);
    expect(await screen.findByText("DASHBOARD")).toBeInTheDocument();
  });
});

describe("Settings", () => {
  it("shows server status in friendly words", async () => {
    vi.spyOn(api, "health").mockResolvedValue(testHealth({ status: "degraded", whisper: "loading", llm: "available", asr_mock: true, uptime_sec: 7200 }));
    renderAt("/settings", state(), <Settings />);
    expect(await screen.findByTestId("srv-whisper")).toHaveAttribute("data-dot", "wait");
    expect(screen.getByTestId("srv-backend")).toHaveAttribute("data-dot", "ok");
    expect(screen.getByTestId("srv-llm")).toHaveAttribute("data-dot", "ok");
    expect(screen.getByTestId("srv-db")).toHaveAttribute("data-dot", "ok");
    expect(screen.getByTestId("srv-mock")).toBeInTheDocument();
    expect(screen.getByTestId("srv-version")).toHaveTextContent("2 घंटे");
    expect(screen.getByTestId("server-overall")).toHaveTextContent("तैयार हो रही");
    expect(screen.queryByRole("button", { name: /^← / })).not.toBeInTheDocument();
  });

  it("reports an unreachable server", async () => {
    vi.spyOn(api, "health").mockRejectedValue(new Error("down"));
    renderAt("/settings", state(), <Settings />);
    await waitFor(() => expect(screen.getByTestId("srv-backend")).toHaveAttribute("data-dot", "bad"));
    expect(overallKey(null)).toBe("dash_srv_unreachable");
  });

  it("deletes only after a spoken double confirm", async () => {
    vi.spyOn(api, "health").mockResolvedValue(testHealth());
    const s = state();
    renderAt("/settings", s, <Settings />);
    await userEvent.click(screen.getByTestId("delete-start"));
    expect(screen.getByTestId("delete-step-1")).toBeInTheDocument();
    expect(s.say).toHaveBeenCalledWith(expect.stringContaining("सच में"));
    await userEvent.click(screen.getByRole("button", { name: "हाँ, आगे" }));
    expect(s.deleteAll).not.toHaveBeenCalled();
    expect(screen.getByTestId("delete-step-2")).toBeInTheDocument();
    expect(s.say).toHaveBeenCalledWith(expect.stringContaining("आख़िरी बार"));
    await userEvent.click(screen.getByRole("button", { name: /हमेशा के लिए मिटाएँ/ }));
    expect(s.deleteAll).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("ROOT")).toBeInTheDocument();
  });

  it("cancel goes back to the start", async () => {
    vi.spyOn(api, "health").mockResolvedValue(testHealth());
    const s = state();
    renderAt("/settings", s, <Settings />);
    await userEvent.click(screen.getByTestId("delete-start"));
    await userEvent.click(screen.getByRole("button", { name: "नहीं" }));
    expect(screen.getByTestId("delete-start")).toBeInTheDocument();
    expect(s.deleteAll).not.toHaveBeenCalled();
  });
});
