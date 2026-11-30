import { render, screen, within } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { AssessResult, Child } from "@contracts/types";
import Result from "@/components/app/screens/Result";
import { AppContext, type AppState } from "@/state/context";
import { DEFAULT_PREFS } from "@/lib/prefs";
import { demoBackend, type Backend } from "@/lib/service";
import { testQueryClient } from "./renderApp";

const child: Child = { id: 7, name: "रिया", grade: 2, avatar: "lion", reading_language: "hi", created_at: "2026-11-28T00:00:00Z" };

const result: AssessResult = {
  attempt_id: 3,
  language: "hi",
  transcript: "सोनू बजार दादी",
  word_results: [
    { word: "सोनू", status: "correct", heard: "सोनू" },
    { word: "खिड़की", status: "wrong", heard: "खड़ी" },
    { word: "हरी", status: "skipped" },
    { word: "बाज़ार", status: "check", heard: "बाजर" },
  ],
  insertions: 0,
  correct: 1,
  total: 4,
  cwpm: 42,
  accuracy: 0.25,
  duration_sec: 10,
  long_pauses: [],
  difficult_words: ["खिड़की", "हरी", "बाज़ार"],
  band: "yellow",
  change_vs_last: 5,
  feedback_text_hi: "आज रिया ने 42 शब्द प्रति मिनट सही पढ़े।",
  feedback_text_en: "Today Riya read 42 words correctly per minute.",
  feedback_source: "template",
};

function state(over: Partial<AppState> = {}): AppState {
  return {
    prefs: { ...DEFAULT_PREFS, consent: true },
    updatePrefs: () => {},
    mode: "server",
    health: { kind: "unknown" },
    connection: "online",
    demo: false,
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
    result,
    setResult: () => {},
    deleteAll: async () => {},
    user: null,
    logout: async () => {},
    hindiVoice: true,
    say: vi.fn(async () => {}),
    ...over,
  };
}

function backendWith(r: AssessResult): Backend {
  return { ...demoBackend, kind: "server", getAttempt: vi.fn(async () => r) };
}

function renderResult(s: AppState) {
  const r = s.result ?? result;
  const st = { ...s, backend: s.backend === demoBackend ? backendWith(r) : s.backend };
  return render(
    <QueryClientProvider client={testQueryClient()}>
      <AppContext.Provider value={st}>
        <MemoryRouter initialEntries={[`/result/${r.attempt_id}`]}>
          <Routes>
            <Route path="/result/:attemptId" element={<Result />} />
            <Route path="/read/:passageId" element={<p>READ SCREEN</p>} />
            <Route path="/home" element={<p>HOME</p>} />
          </Routes>
        </MemoryRouter>
      </AppContext.Provider>
    </QueryClientProvider>,
  );
}

describe("Result screen", () => {
  it("shows the CWPM circle coloured by band", async () => {
    renderResult(state());
    const circle = await screen.findByTestId("cwpm-circle");
    expect(circle).toHaveAttribute("data-band", "yellow");
    expect(within(circle).getByText("42")).toBeInTheDocument();
    expect(within(circle).getByText("शब्द प्रति मिनट")).toBeInTheDocument();
    expect(screen.getByText("+5 शब्द")).toBeInTheDocument();
  });

  it("marks all four word statuses with icons that have accessible names", async () => {
    renderResult(state());
    const marks = await screen.findByTestId("word-marks");
    expect(within(marks).getByRole("img", { name: "सही" })).toHaveTextContent("✓");
    expect(within(marks).getByRole("img", { name: "अलग पढ़ा — सुना: खड़ी" })).toHaveTextContent("✗");
    expect(within(marks).getByRole("img", { name: "छूट गया" })).toHaveTextContent("—");
    expect(within(marks).getByRole("img", { name: "फिर देखें — सुना: बाजर" })).toHaveTextContent("?");
    for (const s of ["correct", "wrong", "skipped", "check"]) {
      expect(marks.querySelector(`[data-status="${s}"]`)).not.toBeNull();
    }
    // non-colour signals: underline / strike styles
    expect((marks.querySelector('[data-status="wrong"] span') as HTMLElement).style.textDecorationStyle).toBe("dotted");
    expect((marks.querySelector('[data-status="check"] span') as HTMLElement).style.textDecorationStyle).toBe("wavy");
    expect((marks.querySelector('[data-status="skipped"] span') as HTMLElement).style.textDecorationLine).toBe("line-through");
  });

  it("has a legend with all four statuses", async () => {
    renderResult(state());
    const legend = await screen.findByRole("list", { name: "निशान का मतलब" });
    for (const name of ["सही", "अलग पढ़ा", "छूट गया", "फिर देखें"]) {
      expect(within(legend).getByRole("img", { name })).toBeInTheDocument();
    }
  });

  it("speaks the feedback and replays it on demand", async () => {
    const say = vi.fn(async () => {});
    renderResult(state({ say }));
    await vi.waitFor(() => expect(say).toHaveBeenCalledWith(result.feedback_text_hi));
    await userEvent.click(screen.getByTestId("listen-button"));
    expect(say).toHaveBeenCalledTimes(2);
  });

  it("takes an empty read to a gentle try-again path", async () => {
    const empty: AssessResult = {
      ...result,
      correct: 0,
      cwpm: 0,
      band: "red",
      change_vs_last: null,
      word_results: result.word_results.map((w) => ({ word: w.word, status: "skipped" })),
    };
    renderResult(state({ result: empty }));
    expect(await screen.findByTestId("result-empty")).toBeInTheDocument();
    expect(screen.queryByTestId("cwpm-circle")).toBeNull();
    expect(document.body.textContent).not.toMatch(/fail|असफल/i);
    await userEvent.click(screen.getByRole("button", { name: "फिर से कोशिश करें" }));
    expect(await screen.findByText("READ SCREEN")).toBeInTheDocument();
  });
});
