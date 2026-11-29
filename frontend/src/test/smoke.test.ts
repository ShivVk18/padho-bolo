import fixtures from "@contracts/scoring-fixtures.json";
import tokens from "@contracts/design-tokens.json";
import type { Health } from "@contracts/types";
import { testHealth } from "./fixtures";

test("contracts resolve", () => {
  const h: Health = testHealth();
  expect(h.whisper).toBe("ready");
  expect(fixtures.cases.length).toBeGreaterThanOrEqual(10);
  expect(tokens.color.cream).toBe("#FBF6EF");
});
