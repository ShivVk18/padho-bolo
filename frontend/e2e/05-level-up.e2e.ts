// Levels on this device: 3 perfect readings at level 1 → level 2 celebration (once per attempt).
import { expect, test } from "@playwright/test";
import { fakeSpeech, readStory, setupChild } from "./helpers";

test("3 green readings → level 2 celebration (once)", async ({ page }) => {
  test.setTimeout(120_000);
  await fakeSpeech(page);
  await setupChild(page, "पारो", 1);
  for (let i = 0; i < 3; i++) {
    await page.goto("/home");
    await readStory(page);
    if (i < 2) await expect(page.getByTestId("level-up")).toHaveCount(0);
  }
  const party = page.getByTestId("level-up");
  await expect(party).toBeVisible();
  await expect(party).toContainText("बधाई हो!");
  await expect(party).toContainText("लेवल 2");

  await page.reload();
  await expect(page.getByTestId("result")).toBeVisible();
  await expect(page.getByTestId("level-up")).toHaveCount(0);

  await page.goto("/dashboard");
  await expect(page.getByTestId("page-header")).toContainText("लेवल 2");
});
