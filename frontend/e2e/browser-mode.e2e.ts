// Browser mode: the Vercel default build (no NEXT_PUBLIC_API_URL, no backend at all). Everything is
// stored in IndexedDB on this device; no account is needed and no /api request is ever made.
import { expect, test } from "@playwright/test";

test("no backend: landing → consent → setup → home; data survives a reload", async ({ page }) => {
  const apiCalls: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname.startsWith("/api/") && !r.url().includes("frontend-health")) apiCalls.push(r.url());
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" || /hydrat/i.test(m.text())) errors.push(m.text());
  });

  await page.goto("/");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Try the demo" }).click();
  await expect(page).toHaveURL(/\/welcome$/);
  await page.getByRole("button", { name: /ठीक है, शुरू करें/ }).click();

  await expect(page).toHaveURL(/\/setup$/);
  const setup = page.getByTestId("setup");
  await setup.getByRole("textbox").fill("अनु");
  await setup.getByRole("button", { name: /आगे/ }).click();
  await setup.getByRole("button", { name: /कक्षा 1/ }).click();
  await setup.getByRole("radio", { name: /हिंदी/ }).first().click();
  await setup.locator(".grid button").first().click();
  await expect(page).toHaveURL(/\/(onboarding|home)$/);
  await expect(page.getByTestId("connection-pill").first()).toHaveAttribute("data-connection", "offline");

  await page.goto("/home");
  await expect(page.getByText("अनु").first()).toBeVisible();
  await page.reload();
  await expect(page.getByText("अनु").first()).toBeVisible();

  // a bundled story opens without any server
  await page.getByRole("button", { name: /आज की कहानी पढ़ें/ }).first().click();
  await expect(page).toHaveURL(/\/read\/[^/]+$/);
  await expect(page.getByTestId("passage").or(page.locator("[lang=hi]")).first()).toBeVisible();

  expect(apiCalls).toEqual([]);
  expect(errors).toEqual([]);
});

test("no backend: ?demo=1 shows the whole flow with sample data", async ({ page }) => {
  await page.goto("/?demo=1");
  await expect(page).toHaveURL(/\/home\?demo=1/);
  await expect(page.getByTestId("connection-pill").first()).toHaveAttribute("data-connection", "demo");
  await page.goto("/dashboard?demo=1");
  await expect(page.getByTestId("health-ring")).toBeVisible();
});
