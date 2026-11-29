import { LOCAL_PASSAGES } from "@/data/passages";
import { cachedLevel, rememberLevel } from "./levelCache";
import { localBackend } from "./service";
import type { Child } from "@contracts/types";

test("offline stories follow the last level the server reported", async () => {
  expect(cachedLevel(42, "hi")).toBeUndefined();
  rememberLevel(42, "hi", 4);
  expect(cachedLevel(42, "hi")).toBe(4);
  const child: Child = { id: 42, name: "रिया", grade: 2, avatar: "lion", reading_language: "hi", created_at: "" };
  const p = await localBackend.nextPassage(child);
  const levels = new Set(LOCAL_PASSAGES.filter((x) => x.grade === 2 && x.language === "hi").map((x) => x.level));
  const nearest = [...levels].sort((a, b) => Math.abs(a - 4) - Math.abs(b - 4) || a - b)[0];
  expect(p.level).toBe(nearest);
});
