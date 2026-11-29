import {
  charDistance,
  easierToday,
  initPractice,
  isMatch,
  levelUpSeen,
  markLevelUpSeen,
  MAX_TRIES,
  noteLevel,
  practiceReducer,
  practiceWordsFrom,
  starsEarned,
  type PracticeAction,
  type PracticeState,
} from "./practice";

function run(s: PracticeState, ...actions: PracticeAction[]): PracticeState {
  return actions.reduce(practiceReducer, s);
}
const say = (correct: boolean): PracticeAction[] => [{ type: "record" }, { type: "check" }, { type: "result", correct }];

describe("practice flow reducer", () => {
  it("starts by listening to the first word", () => {
    const s = initPractice(["बाज़ार", "खिड़की"]);
    expect(s.phase).toBe("listen");
    expect(run(s, { type: "listened" }).phase).toBe("ready");
    expect(initPractice([]).phase).toBe("done");
  });

  it("gives 3 tries, then moves on with encouragement", () => {
    let s = run(initPractice(["बाज़ार", "खिड़की"]), { type: "listened" }, ...say(false));
    expect(s.phase).toBe("retry");
    expect(s.tries).toBe(1);
    s = run(s, ...say(false));
    expect(s.phase).toBe("retry");
    s = run(s, ...say(false));
    expect(s.tries).toBe(MAX_TRIES);
    expect(s.phase).toBe("moveOn");
    expect(s.outcomes).toEqual(["missed", null]);
    // no fourth try
    expect(run(s, { type: "record" }).phase).toBe("moveOn");
    s = run(s, { type: "next" });
    expect(s).toMatchObject({ index: 1, tries: 0, phase: "listen" });
  });

  it("a correct answer ticks the word and the last word ends the session", () => {
    let s = run(initPractice(["बाज़ार", "खिड़की", "पानी"]), { type: "listened" }, ...say(true));
    expect(s.phase).toBe("correct");
    s = run(s, { type: "next" }, { type: "listened" }, ...say(false), ...say(true), { type: "next" });
    s = run(s, { type: "listened" }, ...say(false), ...say(false), ...say(false), { type: "next" });
    expect(s.phase).toBe("done");
    expect(s.outcomes).toEqual(["correct", "correct", "missed"]);
    expect(starsEarned(s)).toBe(2);
  });

  it("errors (mic denied, network) do not use up a try", () => {
    let s = run(initPractice(["पानी"]), { type: "listened" }, { type: "record" }, { type: "error", error: "mic_denied" });
    expect(s).toMatchObject({ phase: "ready", tries: 0, error: "mic_denied" });
    s = run(s, { type: "record" });
    expect(s.error).toBeNull();
  });

  it("replay goes back to listening; skip moves on without a verdict", () => {
    const s = run(initPractice(["पानी", "घर"]), { type: "listened" }, { type: "replay" });
    expect(s.phase).toBe("listen");
    const k = run(s, { type: "skip" });
    expect(k).toMatchObject({ index: 1, phase: "listen", outcomes: ["missed", null] });
    expect(run(k, { type: "skip" }).phase).toBe("done");
  });
});

describe("word matching (same rule as the server)", () => {
  it("normalises and allows 1 edit for long words", () => {
    expect(isMatch("बाज़ार", "बाजार")).toBe(true);
    expect(isMatch("गाँव", "गांव")).toBe(true);
    expect(isMatch("खिड़की", "खिड़कि")).toBe(true);
    expect(isMatch("राम", "रम")).toBe(false);
    expect(isMatch("Market", "market")).toBe(true);
    expect(isMatch("cat", "cut")).toBe(false);
    expect(charDistance("kitten", "sitting")).toBe(3);
  });
});

describe("practiceWordsFrom (offline)", () => {
  const now = new Date("2026-11-20T12:00:00Z");
  const at = (days: number) => new Date(now.getTime() - days * 864e5).toISOString();

  it("uses the 14-day window, counts, ordering and reason ties", () => {
    const words = practiceWordsFrom(
      [
        { started_at: at(20), word_results: [{ word: "पुराना", status: "wrong", heard: "x" }] },
        {
          started_at: at(5),
          word_results: [
            { word: "बाज़ार", status: "wrong", heard: "x" },
            { word: "बाज़ार", status: "skipped" },
            { word: "राम", status: "correct", heard: "राम" },
            { word: "पहला", status: "check", heard: "x" },
          ],
          long_pauses: [{ before_word: "उसने", gap_sec: 4 }],
        },
        { started_at: at(1), word_results: [{ word: "दूसरा", status: "check", heard: "x" }] },
      ],
      now,
    );
    expect(words[0]).toEqual({ word: "बाज़ार", reason: "wrong", times: 2 });
    expect(words.map((w) => w.word)).toEqual(["बाज़ार", "दूसरा", "उसने", "पहला"]);
    expect(words.find((w) => w.word === "उसने")?.reason).toBe("pause");
  });

  it("returns at most 5 and skips mastered words", () => {
    const wr = ["क", "ख", "ग", "घ", "च", "छ"].map((word) => ({ word, status: "wrong" as const, heard: "x" }));
    expect(practiceWordsFrom([{ started_at: at(1), word_results: wr }], now)).toHaveLength(5);
    expect(practiceWordsFrom([{ started_at: at(1), word_results: wr }], now, ["क"]).map((w) => w.word)).not.toContain("क");
  });
});

describe("per-device memory", () => {
  beforeEach(() => localStorage.clear());

  it("remembers level-up celebrations per attempt id", () => {
    expect(levelUpSeen("12")).toBe(false);
    markLevelUpSeen("12");
    expect(levelUpSeen("12")).toBe(true);
    expect(levelUpSeen("13")).toBe(false);
  });

  it("survives broken storage", () => {
    localStorage.setItem("padho-bolo:levelup-seen", "{not json");
    expect(levelUpSeen("1")).toBe(false);
    markLevelUpSeen("1");
    expect(levelUpSeen("1")).toBe(true);
    const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(levelUpSeen("1")).toBe(false);
    spy.mockRestore();
  });

  it("detects a recent level-down only (never on the way up)", () => {
    const t0 = Date.UTC(2026, 10, 20);
    expect(noteLevel(1, "hi", 3, t0).easier).toBe(false);
    expect(easierToday(1, "hi", 2, t0 + 1000)).toBe(true); // read-only preview
    expect(noteLevel(1, "hi", 2, t0 + 1000).easier).toBe(true);
    expect(noteLevel(1, "hi", 2, t0 + 3600e3).easier).toBe(true);
    expect(noteLevel(1, "hi", 2, t0 + 25 * 3600e3).easier).toBe(false);
    expect(noteLevel(1, "hi", 3, t0 + 26 * 3600e3).easier).toBe(false);
    expect(noteLevel(1, "en", 1, t0).easier).toBe(false);
  });
});

test("sound-alike practice words count as correct (spec §1b), real misreadings do not", () => {
  expect(isMatch("घर", "गर") && isMatch("पेड़", "पेर") && isMatch("हैं", "है") && isMatch("अच्छी", "अची")).toBe(true);
  expect(isMatch("घर", "घी") || isMatch("आम", "केला")).toBe(false);
});
