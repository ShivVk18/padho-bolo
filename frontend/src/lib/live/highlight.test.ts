import { alignPrefix, displayChunks, expectedKeys, heardKeys, highlightReducer, initialHighlight, type HighlightState } from "./highlight";
import { formatElapsed, errorText } from "./format";

const TEXT = "राम बाज़ार गया। उसने आम खरीदे और घर आया।";

function partial(state: HighlightState, current: number, statuses: ("correct" | "wrong" | "pending")[]) {
  return highlightReducer(state, {
    type: "partial",
    current_index: current,
    words: statuses.map((status, index) => ({ index, status })),
  });
}

describe("live highlight reducer", () => {
  it("applies a server partial", () => {
    const s = partial(initialHighlight(5), 2, ["correct", "wrong", "pending", "pending", "pending"]);
    expect(s.current).toBe(2);
    expect(s.statuses).toEqual(["correct", "wrong", "pending", "pending", "pending"]);
  });

  it("never moves backwards by more than 2 words", () => {
    let s = partial(initialHighlight(8), 6, ["correct", "correct", "correct", "correct", "correct", "correct", "pending", "pending"]);
    s = partial(s, 1, ["correct", "pending", "pending", "pending", "pending", "pending", "pending", "pending"]);
    expect(s.current).toBe(4);
    expect(s.statuses.slice(0, 4)).toEqual(["correct", "correct", "correct", "correct"]);
    expect(s.statuses.slice(4)).toEqual(["pending", "pending", "pending", "pending"]);
  });

  it("keeps a word green once it was read correctly", () => {
    let s = partial(initialHighlight(3), 2, ["correct", "correct", "pending"]);
    s = partial(s, 2, ["correct", "wrong", "pending"]);
    expect(s.statuses[1]).toBe("correct");
  });

  it("returns the same object when nothing changed (no re-render)", () => {
    const s = partial(initialHighlight(3), 1, ["correct", "pending", "pending"]);
    expect(partial(s, 1, ["correct", "pending", "pending"])).toBe(s);
  });

  it("clamps out-of-range indices", () => {
    const s = highlightReducer(initialHighlight(2), { type: "partial", current_index: 9, words: [{ index: 7, status: "correct" }] });
    expect(s.current).toBe(2);
  });

  it("aligns Web Speech text with the same rules", () => {
    const expected = expectedKeys(TEXT);
    let s = initialHighlight(expected.length);
    s = highlightReducer(s, { type: "heard", expected, heard: heardKeys("राम बाजार") });
    expect(s.current).toBe(2);
    expect(s.statuses.slice(0, 3)).toEqual(["correct", "correct", "pending"]);
    s = highlightReducer(s, { type: "heard", expected, heard: heardKeys("राम बाजार गया कमल आम") });
    expect(s.statuses.slice(0, 5)).toEqual(["correct", "correct", "correct", "wrong", "correct"]);
    expect(s.current).toBe(5);
  });

  it("demo marks advance the pointer", () => {
    let s = initialHighlight(3);
    s = highlightReducer(s, { type: "mark", index: 0, status: "correct" });
    s = highlightReducer(s, { type: "mark", index: 1, status: "wrong" });
    expect(s).toEqual({ statuses: ["correct", "wrong", "pending"], current: 2 });
    expect(highlightReducer(s, { type: "mark", index: 9, status: "correct" })).toBe(s);
  });

  it("reset", () => {
    expect(highlightReducer(partial(initialHighlight(2), 1, ["correct", "pending"]), { type: "reset", total: 4 })).toEqual(initialHighlight(4));
  });
});

describe("alignPrefix (mirror of app.live_align)", () => {
  it("unread rest stays pending; stray later word does not leap ahead", () => {
    expect(alignPrefix(["a", "b", "c"], ["a"])).toEqual(["correct", null, null]);
    const st = alignPrefix(["a", "b", "c", "d", "e", "f", "z"], ["a", "b", "z"]);
    expect(st.slice(3)).toEqual([null, null, null, null]);
    expect(alignPrefix(["aaa", "bbb", "ccc", "ddd"], ["aaa", "ccc", "ddd"])).toEqual(["correct", "wrong", "correct", "correct"]);
    expect(alignPrefix([], ["a"])).toEqual([]);
  });
});

describe("display chunks", () => {
  it("keeps punctuation for display and maps chunks to token indices", () => {
    const c = displayChunks("राम बाज़ार गया। — उसने");
    expect(c.map((x) => x.text)).toEqual(["राम", "बाज़ार", "गया।", "—", "उसने"]);
    expect(c.map((x) => x.index)).toEqual([0, 1, 2, -1, 3]);
    expect(expectedKeys("राम बाज़ार गया। — उसने")).toHaveLength(4);
  });
});

it("formats the timer and error texts", () => {
  expect(formatElapsed(0)).toBe("0:00");
  expect(formatElapsed(65_400)).toBe("1:05");
  expect(errorText({ message_hi: "हिंदी", message_en: "en" }, "hi", "x")).toBe("हिंदी");
  expect(errorText({ message_hi: "हिंदी", message_en: "en", isNetwork: true }, "hi", "x")).toBe("x");
  expect(errorText(new Error("boom"), "en", "x")).toBe("x");
});
