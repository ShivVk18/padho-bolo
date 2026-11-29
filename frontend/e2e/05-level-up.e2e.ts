// Level-up celebration: 3 perfect readings at level 1 (seeded via the offline-sync import, which the
// server re-scores deterministically) → the 3rd attempt carries level_change up → full-screen celebration,
// shown once per attempt id.
import { expect, test } from "@playwright/test";
import { API_URL, authHeaders, givePrefs } from "./helpers";

function tokens(text: string): string[] {
  return text.replace(/[।॥,.?!";:\-–—()[\]“”…]/g, " ").split(/\s+/).filter(Boolean);
}

test("3 green readings → level 2 celebration (once)", async ({ page, request }) => {
  const headers = await authHeaders(request);
  const c = await (await request.post(`${API_URL}/children`, { data: { name: "पारो", grade: 2, avatar: "cat", reading_language: "hi" }, headers })).json();
  let last: { attempt_id: number; level_change?: { direction: string; to: number } | null } | null = null;
  for (let i = 0; i < 3; i++) {
    const p = await (await request.get(`${API_URL}/passages/next?child_id=${c.id}`, { headers })).json();
    const toks = tokens(p.text);
    const recognised = toks.map((w, j) => ({ word: w, start: 0.3 + j * 0.4, end: 0.3 + j * 0.4 + 0.3, prob: 0.99 }));
    const r = await request.post(`${API_URL}/attempts/import`, {
      headers,
      data: {
        client_attempt_id: `e2e-level-${c.id}-${i}`,
        child_id: c.id,
        passage_id: p.id,
        passage_text: p.text,
        language: "hi",
        grade: 2,
        recognised,
        duration_sec: Math.max(3, 0.4 * toks.length),
        started_at: new Date(Date.now() - (3 - i) * 60_000).toISOString(),
      },
    });
    expect(r.ok(), await r.text()).toBeTruthy();
    last = await r.json();
  }
  expect(last?.level_change?.direction).toBe("up");
  expect(last?.level_change?.to).toBe(2);

  await givePrefs(page, c.id);
  await page.goto(`/result/${last!.attempt_id}`);
  const party = page.getByTestId("level-up");
  await expect(party).toBeVisible();
  await expect(party).toContainText("बधाई हो!");
  await expect(party).toContainText("लेवल 2");

  await page.reload();
  await expect(page.getByTestId("result")).toBeVisible();
  await expect(page.getByTestId("level-up")).toHaveCount(0);

  // the dashboard shows the new level
  await page.goto("/dashboard");
  await expect(page.getByTestId("page-header")).toContainText("लेवल 2");
});
