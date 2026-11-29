// Friendly 404 and the no-backend demo.
import { expect, test } from "@playwright/test";
import { givePrefs, killApi, seedChild } from "./helpers";

test("404 page → घर जाएँ → home", async ({ page, request }) => {
  const { childId } = await seedChild(request, "रोहन", false);
  await givePrefs(page, childId);
  await page.goto("/yeh-page-nahin-hai");
  await expect(page.getByTestId("not-found")).toBeVisible();
  await page.getByRole("button", { name: /घर जाएँ/ }).or(page.getByRole("link", { name: /घर जाएँ/ })).first().click();
  await expect(page).toHaveURL(/\/home$/);
});

test("?demo=1 works with no backend", async ({ page }) => {
  await killApi(page);
  await page.goto("/?demo=1");
  await expect(page).toHaveURL(/\/home/);
  // in-app navigation (demo mode lives in app state)
  await page.getByTestId("bottom-nav").getByRole("link", { name: "प्रगति" }).click();
  await expect(page.getByTestId("connection-pill")).toHaveAttribute("data-connection", "demo");
  await expect(page.getByTestId("dashboard")).toBeVisible();
  await expect(page.getByTestId("health-ring")).toBeVisible();
  await page.getByRole("link", { name: /सभी बच्चे देखें/ }).click();
  await expect(page.getByTestId("overview-row").first()).toBeVisible();
});
