// Refresh-safety and persistence: everything lives in IndexedDB and survives reloads.
import { expect, test } from "@playwright/test";
import { addChild, fakeSpeech, readStory, setupChild } from "./helpers";

test("refresh on /result/:id and /dashboard keeps the data", async ({ page }) => {
  await fakeSpeech(page);
  await setupChild(page, "कबीर");
  const url = await readStory(page);
  const cwpm = (await page.getByTestId("cwpm-circle").textContent()) ?? "";
  await page.reload();
  await expect(page).toHaveURL(url);
  await expect(page.getByTestId("cwpm-circle")).toHaveText(cwpm);
  await page.goto("/dashboard");
  await expect(page.getByTestId("dashboard-header")).toContainText("कबीर");
  await page.reload();
  await expect(page.getByTestId("dashboard-header")).toContainText("कबीर");
  await expect(page.getByTestId("health-ring")).toBeVisible();
});

test("new child: friendly empty dashboard → first story", async ({ page }) => {
  await setupChild(page, "ज़ोया");
  await page.goto("/dashboard");
  await expect(page.getByTestId("dashboard-empty")).toBeVisible();
  await page.getByRole("button", { name: /पहली कहानी पढ़ें/ }).click();
  await expect(page).toHaveURL(/\/read\/\d+$/);
});

test("two children: the overview opens each child's dashboard", async ({ page }) => {
  await setupChild(page, "ईशा");
  await page.goto("/setup");
  await addChild(page, "आरव", 2);
  await page.goto("/dashboard/all");
  const rows = page.getByTestId("overview-row");
  await expect(rows).toHaveCount(2);
  await rows.filter({ hasText: "ईशा" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId("dashboard-header")).toContainText("ईशा");
});
