import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { Child, Passage } from "@contracts/types";
import { LevelPath } from "@/components/learn/LevelPath";
import { LevelUpCelebration } from "@/components/learn/LevelUpCelebration";
import { PracticeSession } from "@/components/learn/PracticeSession";
import { api } from "@/lib/api";
import type { PracticeChecker, WordAttempt } from "@/lib/practiceEngine";
import { DEFAULT_PREFS } from "@/lib/prefs";
import { demoBackend } from "@/lib/service";
import Home from "@/components/app/screens/Home";
import Practice from "@/components/app/screens/Practice";
import { AppContext, type AppState } from "@/state/context";
import { testHealth } from "@/test/fixtures";

const child: Child = { id: 7, name: "रिया", grade: 2, avatar: "lion", reading_language: "hi", created_at: "2026-11-28T00:00:00Z" };
const passage: Passage = { id: 213, grade: 2, language: "hi", text: "नमस्ते।", source: "seed", level: 3 };

function state(over: Partial<AppState> = {}): AppState {
  return {
    prefs: { ...DEFAULT_PREFS, consent: true },
    updatePrefs: () => {},
    mode: "server",
    health: { kind: "ok", health: testHealth() },
    connection: "online",
    demo: false,
    enterDemo: () => {},
    exitDemo: () => {},
    chooseBrowserFallback: () => {},
    backend: { ...demoBackend, nextPassage: vi.fn(async () => passage) },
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
  } as AppState;
}

function wrap(ui: ReactNode, s: AppState, path = "/") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AppContext.Provider value={s}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path={path} element={ui} />
            <Route path="/read/:id" element={<ReadStub />} />
            <Route path="/home" element={<p>HOME SCREEN</p>} />
            <Route path="/practice" element={<p>PRACTICE SCREEN</p>} />
          </Routes>
        </MemoryRouter>
      </AppContext.Provider>
    </QueryClientProvider>,
  );
}

function ReadStub() {
  return <p>READ {window.location.pathname}</p>;
}

/** A checker the test controls: each start() resolves with the next scripted verdict. */
function scripted(verdicts: boolean[]): PracticeChecker & { calls: string[] } {
  const calls: string[] = [];
  return {
    kind: "server",
    counted: true,
    calls,
    start(word) {
      calls.push(word);
      const correct = verdicts.shift() ?? false;
      const attempt: WordAttempt = { correct, heard: correct ? word : "कुछ" };
      return { stop: () => {}, cancel: () => {}, recorded: Promise.resolve(), done: Promise.resolve(attempt) };
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("LevelPath", () => {
  it("renders 5 stones with the current one highlighted and the progress dots", () => {
    render(<LevelPath level={3} progress={2 / 3} />);
    const path = screen.getByTestId("level-path");
    expect(path).toHaveAttribute("data-level", "3");
    expect(path).toHaveAccessibleName("लेवल 3 में से 5। अगले लेवल तक 2 / 3 कहानियाँ।");
    const states = [...path.querySelectorAll("[data-stone]")].map((el) => el.getAttribute("data-state"));
    expect(states).toEqual(["done", "done", "current", "future", "future"]);
    expect(screen.getByTestId("level-progress")).toHaveAttribute("data-done", "2");
  });

  it("clamps out-of-range values and shows the top level", () => {
    render(<LevelPath level={9} progress={0} compact />);
    expect(screen.getByTestId("level-path")).toHaveAttribute("data-level", "5");
    expect(screen.queryByTestId("level-progress")).toBeNull();
  });
});

describe("LevelUpCelebration", () => {
  it("is shown once per attempt id, speaks the message and can be dismissed", async () => {
    const s = state();
    const onDone = vi.fn();
    const { unmount } = wrap(<LevelUpCelebration childName="रिया" level={3} attemptId="42" onDone={onDone} />, s);
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("बधाई हो! रिया अब लेवल 3 पर है!");
    await waitFor(() => expect(s.say).toHaveBeenCalledWith("बधाई हो! रिया अब लेवल 3 पर है!"));
    await userEvent.click(screen.getByRole("button", { name: /आगे बढ़ें/ }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onDone).toHaveBeenCalled();
    unmount();

    // same attempt again (e.g. a refresh on /result/42) → nothing
    const again = wrap(<LevelUpCelebration childName="रिया" level={3} attemptId="42" />, state());
    expect(screen.queryByRole("dialog")).toBeNull();
    again.unmount();
    // a new level-up attempt → shown
    wrap(<LevelUpCelebration childName="रिया" level={4} attemptId="43" />, state());
    expect(screen.getByRole("dialog")).toHaveTextContent("लेवल 4");
  });
});

describe("PracticeSession", () => {
  it("3 tries per word, then moves on; stars on the end screen", async () => {
    const checker = scripted([false, false, false, true]);
    const onReadStory = vi.fn();
    const s = state();
    wrap(<PracticeSession words={["बाज़ार", "खिड़की"]} language="hi" checker={checker} onReadStory={onReadStory} onHome={() => {}} speakWords={false} />, s);
    expect(screen.getByTestId("practice-word")).toHaveTextContent("बाज़ार");
    const mic = () => screen.findByRole("button", { name: "बटन दबाकर शब्द बोलो" });
    for (let i = 0; i < 3; i++) await userEvent.click(await mic());
    await screen.findByText(/कोई बात नहीं/);
    expect(screen.queryByRole("button", { name: "बटन दबाकर शब्द बोलो" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /अगला शब्द/ }));
    expect(screen.getByTestId("practice-word")).toHaveTextContent("खिड़की");
    await userEvent.click(await mic());
    expect(await screen.findByTestId("tick")).toBeInTheDocument();
    expect(s.say).toHaveBeenCalledWith("शाबाश! 'खिड़की' बिल्कुल सही।");
    const dots = [...screen.getByTestId("progress-dots").querySelectorAll("[data-dot]")].map((d) => d.getAttribute("data-dot"));
    expect(dots).toEqual(["missed", "correct"]);
    await userEvent.click(screen.getByRole("button", { name: /पूरा हुआ/ }));
    const done = await screen.findByTestId("practice-done");
    expect(done.querySelector("[data-stars]")).toHaveAttribute("data-stars", "1");
    expect(s.say).toHaveBeenCalledWith("बहुत बढ़िया! आज 2 में से 1 शब्द सही बोले। अब एक कहानी पढ़ें?");
    expect(checker.calls).toEqual(["बाज़ार", "बाज़ार", "बाज़ार", "खिड़की"]);
    await userEvent.click(screen.getByRole("button", { name: /कहानी पढ़ें/ }));
    expect(onReadStory).toHaveBeenCalled();
  });

  it("asks gently to try again after a miss", async () => {
    wrap(<PracticeSession words={["पानी"]} language="hi" checker={scripted([false])} onReadStory={() => {}} onHome={() => {}} speakWords={false} />, state());
    await userEvent.click(await screen.findByRole("button", { name: "बटन दबाकर शब्द बोलो" }));
    expect(await screen.findByText("फिर से!")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "फिर से सुनो: पानी" })).toBeInTheDocument();
  });
});

describe("Practice screen", () => {
  it("celebrates when there are no difficult words and offers a story", async () => {
    vi.spyOn(api, "practiceWords").mockResolvedValue({ language: "hi", words: [] });
    const s = state();
    wrap(<Practice />, s, "/practice-test");
    expect(await screen.findByText("कोई कठिन शब्द नहीं! 🎉")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "कहानी पढ़ें" }));
    expect(await screen.findByText("READ /")).toBeInTheDocument();
    expect(s.backend.nextPassage).toHaveBeenCalledWith(child);
  });

  it("demo mode: scripted words, always correct", async () => {
    const s = state({ demo: true, mode: "demo", connection: "demo" });
    wrap(<Practice />, s, "/practice-test");
    expect(await screen.findByTestId("practice-word")).toBeInTheDocument();
    await act(async () => {
      await userEvent.click(await screen.findByRole("button", { name: "बटन दबाकर शब्द बोलो" }));
    });
    expect(await screen.findByTestId("tick", {}, { timeout: 3000 })).toBeInTheDocument();
  });
});

describe("Home", () => {
  it("shows the level path + today's plan and starts the next story at /read/:id", async () => {
    vi.spyOn(api, "level").mockResolvedValue({
      language: "hi", grade: 2, level: 2, max_level: 5, progress_to_next: 1 / 3, rule_hi: "", rule_en: "",
    });
    vi.spyOn(api, "practiceWords").mockResolvedValue({
      language: "hi",
      words: [
        { word: "बाज़ार", reason: "wrong", times: 2 },
        { word: "खिड़की", reason: "check", times: 1 },
        { word: "पानी", reason: "skipped", times: 1 },
        { word: "घर", reason: "skipped", times: 1 },
      ],
    });
    const s = state();
    wrap(<Home />, s, "/home-test");
    expect(await screen.findByTestId("level-path")).toHaveAttribute("data-level", "2");
    expect(await screen.findByText("आज: 1 कहानी + 3 शब्द अभ्यास")).toBeInTheDocument();
    expect(screen.getByTestId("today-plan")).toHaveAttribute("href", "/practice");
    await userEvent.click(screen.getByRole("button", { name: "आज की कहानी पढ़ें" }));
    await waitFor(() => expect(s.backend.nextPassage).toHaveBeenCalledWith(child));
    expect(await screen.findByText("READ /")).toBeInTheDocument();
  });

  it("after a level-down says only the gentle line", async () => {
    localStorage.setItem("padho-bolo:learn-level", JSON.stringify({ "7:hi": { level: 3 } }));
    vi.spyOn(api, "level").mockResolvedValue({
      language: "hi", grade: 2, level: 2, max_level: 5, progress_to_next: 0, rule_hi: "", rule_en: "",
    });
    vi.spyOn(api, "practiceWords").mockResolvedValue({ language: "hi", words: [] });
    wrap(<Home />, state(), "/home-test");
    expect(await screen.findByText("आज आसान कहानी पढ़ेंगे।")).toBeInTheDocument();
    expect(screen.getByText("आज: 1 कहानी")).toBeInTheDocument();
  });
});
