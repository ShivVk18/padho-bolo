import { beforeEach, describe, expect, it } from "vitest";
import type { Child } from "@contracts/types";
import { getDb } from "./db";
import { healthScore, healthStatus, localDashboard, localOverview, trendFactor } from "./localDashboard";

const child: Child = { id: 7001, name: "अनु", grade: 1, avatar: "lion", reading_language: "hi" } as Child;
const DAY = 864e5;
const NOW = new Date("2026-11-30T10:00:00").getTime();

function attempt(daysAgo: number, cwpm: number, accuracy: number, band: "green" | "yellow" | "red", wrong: string[] = []) {
  return {
    child_id: child.id,
    passage_id: 101,
    language: "hi" as const,
    started_at: new Date(NOW - daysAgo * DAY).toISOString(),
    passage_text: "मीना के पास एक लाल गेंद है।",
    duration_sec: 60,
    client_attempt_id: `t-${daysAgo}-${cwpm}`,
    recognised: [],
    grade: 1 as const,
    pending_sync: 0,
    server_attempt_id: null,
    result: { cwpm, accuracy, band, word_results: wrong.map((w) => ({ word: w, status: "wrong" as const })), long_pauses: [] },
  };
}

describe("local dashboard (ported formulas)", () => {
  beforeEach(async () => {
    await getDb().attempts.where("child_id").equals(child.id).delete();
  });

  it("health score formula and bands", () => {
    expect(healthScore(25, 25, 1, 1, 7)).toBe(100);
    expect(healthScore(null, 25, null, 0.5, 0)).toBe(10);
    expect(healthStatus(70)).toBe("strong");
    expect(healthStatus(40)).toBe("growing");
    expect(healthStatus(39)).toBe("needs_support");
    expect(trendFactor(30, 27)).toBe(1);
    expect(trendFactor(null, 27)).toBe(0.5);
  });

  it("no readings: fresh start, never 'needs support'", async () => {
    const d = await localDashboard(child, "hi", NOW);
    expect(d.kpis.total_attempts).toBe(0);
    expect(d.reading_health).toMatchObject({ score: 0, status: "growing" });
    expect(d.activity_calendar).toHaveLength(35);
  });

  it("kpis, trend, difficult words and recent readings from stored attempts", async () => {
    const db = getDb();
    for (const a of [attempt(10, 20, 0.8, "red", ["गेंद"]), attempt(2, 28, 0.9, "yellow", ["गेंद", "लाल"]), attempt(1, 32, 0.95, "green")])
      await db.attempts.add(a as never);
    const d = await localDashboard(child, "hi", NOW);
    expect(d.kpis.latest_cwpm).toBe(32);
    expect(d.kpis.avg_cwpm_7d).toBe(30);
    expect(d.kpis.change_vs_prev_7d).toBe(10);
    expect(d.kpis.total_attempts).toBe(3);
    expect(d.difficult_words[0]).toMatchObject({ word: "गेंद", times: 2 });
    expect(d.recent_attempts.map((r) => r.cwpm)).toEqual([32, 28, 20]);
    expect(d.reading_health.summary_hi).toContain("10 शब्द प्रति मिनट ज़्यादा");
    const o = await localOverview([child], NOW);
    expect(o.children[0]).toMatchObject({ last_cwpm: 32, trend: "up", total_attempts: 3 });
  });
});
