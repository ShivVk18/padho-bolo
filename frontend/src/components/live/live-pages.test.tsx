import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import Checking from "@/components/app/screens/Checking";
import Read from "@/components/app/screens/Read";
import { DEFAULT_PREFS } from "@/lib/prefs";
import { demoBackend } from "@/lib/service";
import { qk } from "@/lib/queryKeys";
import { _resetSessionsForTests, registerSession } from "@/lib/sessions";
import { AppContext, type AppState } from "@/state/context";
import { testQueryClient } from "@/test/renderApp";
import { child, fakeResult } from "@/lib/live/fakes.test-utils";

function state(over: Partial<AppState> = {}): AppState {
  return {
    prefs: { ...DEFAULT_PREFS, consent: true },
    updatePrefs: () => {},
    mode: "demo",
    health: { kind: "unknown" },
    connection: "demo",
    demo: true,
    enterDemo: () => {},
    exitDemo: () => {},
    chooseBrowserFallback: () => {},
    backend: demoBackend,
    children: [child],
    child,
    addChild: async () => child,
    selectChild: () => {},
    removeChild: async () => {},
    setReadingLanguage: async () => {},
    passage: null,
    loadPassage: async () => null,
    startAssess: () => {},
    assessing: null,
    result: null,
    setResult: () => {},
    deleteAll: async () => {},
    user: null,
    logout: async () => {},
    hindiVoice: true,
    say: vi.fn(async () => {}),
    ...over,
  };
}

function ResultStub() {
  const { attemptId } = useParams();
  return <p>RESULT {attemptId}</p>;
}

function renderAt(path: string, s: AppState = state(), qc = testQueryClient()) {
  render(
    <QueryClientProvider client={qc}>
      <AppContext.Provider value={s}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/read/:passageId" element={<Read />} />
            <Route path="/checking/:sessionId" element={<Checking />} />
            <Route path="/result/:attemptId" element={<ResultStub />} />
            <Route path="/home" element={<p>HOME</p>} />
          </Routes>
        </MemoryRouter>
      </AppContext.Provider>
    </QueryClientProvider>,
  );
  return { qc, s };
}

beforeEach(() => _resetSessionsForTests());

describe("Read (demo engine)", () => {
  afterEach(() => vi.useRealTimers());

  it("countdown → scripted live highlighting → checking → /result/demo-1", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const s = state();
    const { qc } = renderAt("/read/201", s);
    expect(await screen.findByTestId("live-passage")).toHaveTextContent("सोनू");
    await user.click(screen.getByRole("button", { name: "शुरू करें" }));
    expect(await screen.findByTestId("countdown")).toHaveTextContent("3");
    expect(s.say).toHaveBeenCalledWith("तीन");
    await act(() => vi.advanceTimersByTimeAsync(3100));
    expect(s.say).toHaveBeenCalledWith("एक");
    expect(screen.getByRole("button", { name: "रुकें" })).toBeInTheDocument();
    expect(screen.getByTestId("live-note")).toHaveTextContent("डेमो");
    await act(() => vi.advanceTimersByTimeAsync(2500));
    const passage = screen.getByTestId("live-passage");
    expect(passage.querySelectorAll('[data-status="correct"]').length).toBeGreaterThan(3);
    expect(passage.querySelectorAll('[data-status="current"]')).toHaveLength(1);
    await act(() => vi.advanceTimersByTimeAsync(3000)); // demo auto-stop → checking
    expect(screen.getByText("जाँच हो रही है…")).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(await screen.findByText("RESULT demo-1")).toBeInTheDocument();
    expect(qc.getQueryData(qk.attempt("demo-1"))).toMatchObject({ language: "hi" });
  });

  it("stop button ends early", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderAt("/read/201");
    await user.click(await screen.findByRole("button", { name: "शुरू करें" }));
    await act(() => vi.advanceTimersByTimeAsync(3100));
    await user.click(screen.getByRole("button", { name: "रुकें" }));
    expect(screen.getByText("जाँच हो रही है…")).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(await screen.findByText("RESULT demo-1")).toBeInTheDocument();
  });

  it("offline without Web Speech asks for Chrome", async () => {
    const s = state({ mode: "browser", connection: "offline", demo: false });
    renderAt("/read/201", s);
    await userEvent.click(await screen.findByRole("button", { name: "शुरू करें" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Chrome");
  });
});

describe("Checking", () => {
  it("no pending session (refresh) → home", async () => {
    renderAt("/checking/nope");
    expect(await screen.findByText("HOME")).toBeInTheDocument();
  });

  it("caches the result, invalidates, and replaces with /result/:id", async () => {
    const qc = testQueryClient();
    const inv = vi.spyOn(qc, "invalidateQueries");
    registerSession({ id: "s1", childId: 7, passageId: 4, promise: Promise.resolve({ routeId: "55", result: fakeResult({ attempt_id: 55 }) }) });
    renderAt("/checking/s1", state(), qc);
    expect(await screen.findByText("RESULT 55")).toBeInTheDocument();
    expect(qc.getQueryData(qk.attempt("55"))).toMatchObject({ attempt_id: 55 });
    expect(inv).toHaveBeenCalledWith({ queryKey: ["progress", 7] });
  });

  it("error is spoken, retry re-runs the check", async () => {
    const s = state();
    const err = Object.assign(new Error("x"), { message_hi: "आवाज़ पहचानने में दिक्कत हुई।", message_en: "asr" });
    const retry = vi.fn(async () => ({ routeId: "56", result: fakeResult({ attempt_id: 56 }) }));
    registerSession({ id: "s2", childId: 7, passageId: 4, promise: Promise.reject(err), retry });
    renderAt("/checking/s2", s);
    expect(await screen.findByRole("alert")).toHaveTextContent("आवाज़ पहचानने में दिक्कत हुई।");
    expect(s.say).toHaveBeenCalledWith("आवाज़ पहचानने में दिक्कत हुई।");
    await userEvent.click(screen.getByRole("button", { name: "फिर से कोशिश करें" }));
    expect(await screen.findByText("RESULT 56")).toBeInTheDocument();
  });

  it("error without retry → read the story again", async () => {
    registerSession({ id: "s3", childId: 7, passageId: 201, promise: Promise.reject(new Error("x")) });
    renderAt("/checking/s3");
    await userEvent.click(await screen.findByRole("button", { name: "फिर से पढ़ें" }));
    expect(await screen.findByTestId("live-passage")).toBeInTheDocument();
  });
});
