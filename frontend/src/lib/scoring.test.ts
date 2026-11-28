import fixtures from "@contracts/scoring-fixtures.json";
import type { RecognisedWord } from "@contracts/types";
import { BANDS, normaliseWord, score, tokenise } from "./scoring";

interface FixtureCase {
  name: string;
  expected_text: string;
  grade: number;
  duration_override_sec?: number | null;
  recognised_words: RecognisedWord[];
  expected_output: unknown;
}

const cases = (fixtures as unknown as { cases: FixtureCase[] }).cases;

describe("scoring fixtures", () => {
  it("has cases", () => {
    expect(cases.length).toBeGreaterThan(0);
  });

  it.each(cases.map((c) => [c.name, c] as const))("%s", (_name, c) => {
    const out = score(c.expected_text, c.recognised_words, {
      grade: c.grade,
      durationOverrideSec: c.duration_override_sec ?? undefined,
    });
    // toStrictEqual: `heard` must be absent (not undefined) for skipped words
    expect(out).toStrictEqual(c.expected_output);
    for (const w of out.word_results) {
      if (w.status === "skipped") expect(Object.hasOwn(w, "heard")).toBe(false);
    }
  });
});

describe("normaliseWord", () => {
  it("removes nukta (combining and precomposed)", () => {
    expect(normaliseWord("बाज़ार")).toBe("बाजार");
    expect(normaliseWord("फ़ल")).toBe("फल");
  });
  it("maps chandrabindu to anusvara", () => {
    expect(normaliseWord("माँ")).toBe("मां");
  });
  it("strips ZWJ/ZWNJ and lowercases Latin", () => {
    expect(normaliseWord("क‍्‌ष")).toBe("क्ष");
    expect(normaliseWord("HeLLo")).toBe("hello");
  });
});

describe("tokenise", () => {
  it("splits on punctuation and whitespace", () => {
    expect(tokenise("राम, बाज़ार गया।  उसने— “आम” खरीदे…")).toEqual(["राम", "बाज़ार", "गया", "उसने", "आम", "खरीदे"]);
  });
  it("returns [] for punctuation only", () => {
    expect(tokenise(" ।। ... ")).toEqual([]);
  });
});

describe("BANDS", () => {
  it("defines grades 1-3 and unknown grade falls back to 2", () => {
    expect(Object.keys(BANDS)).toEqual(["1", "2", "3"]);
    expect(score("राम", [{ word: "राम", start: 0, end: 1, prob: null }], { grade: 9 }).band).toBe("red");
  });
});
