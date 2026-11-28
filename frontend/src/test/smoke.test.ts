import fixtures from "@contracts/scoring-fixtures.json";
import tokens from "@contracts/design-tokens.json";
import type { Health } from "@contracts/types";

test("contracts resolve", () => {
  const h: Health = { whisper: "ready", llm: "unavailable", version: "x" };
  expect(h.whisper).toBe("ready");
  expect(fixtures.cases.length).toBeGreaterThanOrEqual(10);
  expect(tokens.color.cream).toBe("#FBF6EF");
});
