import { describe, expect, it } from "vitest";
import { levelChangeOf, levelInfo, replayLevels } from "./levels";
import { masteredWords, recordPractice } from "./mastery";

const g = { band: "green" as const, accuracy: 0.95 };
const r = { band: "red" as const, accuracy: 0.3 };
const y = { band: "yellow" as const, accuracy: 0.8 };

describe("levels on this device", () => {
  it("3 green ≥ 90% at the current level → up; the streak restarts after a change", () => {
    expect(replayLevels([g, g]).level).toBe(1);
    expect(replayLevels([g, g, g]).level).toBe(2);
    expect(levelChangeOf([g, g, g], "रिया")).toMatchObject({ from: 1, to: 2, direction: "up", message_hi: "बधाई हो! रिया अब लेवल 2 पर है!" });
    expect(replayLevels([g, g, g, g]).level).toBe(2);
    expect(replayLevels([g, g, g, g, g, g]).level).toBe(3);
  });
  it("3 red at the current level → gently down, never below 1", () => {
    expect(replayLevels([r, r, r]).level).toBe(1);
    expect(replayLevels([g, g, g, r, r, r]).level).toBe(1);
    expect(levelChangeOf([g, g, g, r, r, r], "x")?.direction).toBe("down");
  });
  it("progress counts the qualifying streak", () => {
    expect(levelInfo([g, y, g, g], 2, "hi").progress_to_next).toBeCloseTo(2 / 3, 2);
  });
});

describe("practice mastery", () => {
  it("3 correct in a row masters a word; a miss resets", () => {
    expect(recordPractice(1, "hi", "खेत", true)).toBe(false);
    recordPractice(1, "hi", "खेत", false);
    recordPractice(1, "hi", "खेत", true);
    recordPractice(1, "hi", "खेत", true);
    expect(recordPractice(1, "hi", "खेत", true)).toBe(true);
    expect(masteredWords(1, "hi")).toContain("खेत");
    expect(masteredWords(1, "en")).toEqual([]);
  });
});
