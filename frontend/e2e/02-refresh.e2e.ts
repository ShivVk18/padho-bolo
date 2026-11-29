// Refresh-safety: /result/:id and /dashboard load by id after a reload.
import { expect, test } from "@playwright/test";
import { givePrefs, seedChild } from "./helpers";

test("refresh on /result/:id keeps the result", async ({ page, request }) => {
  const { childId, attemptId } = await seedChild(request, "कबीर");
  await givePrefs(page, childId);
  await page.goto(`/result/${attemptId}`);
  await expect(page.getByTestId("result")).toBeVisible();
  const cwpm = (await page.getByTestId("cwpm-circle").textContent()) ?? "";
  await page.reload();
  await expect(page).toHaveURL(new RegExp(`/result/${attemptId}$`));
  await expect(page.getByTestId("result")).toBeVisible();
  await expect(page.getByTestId("cwpm-circle")).toHaveText(cwpm);
});

test("refresh on /dashboard keeps the same child", async ({ page, request }) => {
  const { childId } = await seedChild(request, "मीरा");
  await givePrefs(page, childId);
  await page.goto("/dashboard");
  await expect(page.getByTestId("dashboard-header")).toContainText("मीरा");
  await page.reload();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId("dashboard-header")).toContainText("मीरा");
  await expect(page.getByTestId("health-ring")).toBeVisible();
});

test("new child: friendly empty dashboard → first story", async ({ page, request }) => {
  const { childId } = await seedChild(request, "ज़ोया", false);
  await givePrefs(page, childId);
  await page.goto("/dashboard");
  await expect(page.getByTestId("dashboard-empty")).toBeVisible();
  await page.getByRole("button", { name: /पहली कहानी पढ़ें/ }).click();
  await expect(page).toHaveURL(/\/read\/\d+$/);
});

test("all-children overview opens a child's dashboard", async ({ page, request }) => {
  const { childId } = await seedChild(request, "ईशा");
  await givePrefs(page);
  await page.goto("/dashboard/all");
  const row = page.locator(`[data-testid="overview-row"][data-child="${childId}"]`);
  await expect(row).toBeVisible();
  await row.click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId("dashboard-header")).toContainText("ईशा");
});
