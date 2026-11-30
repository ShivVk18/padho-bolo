// Backend unreachable (every /api request fails): offline badge + the phone fallback keeps working.
import { expect, test } from "@playwright/test";
import { bottomNav, givePrefs, killApi, seedChild } from "./helpers";

test("server down → offline pill, cached child, bundled story, dashboard note", async ({ page, request }) => {
  const { childId } = await seedChild(request, "तारा", false);
  await givePrefs(page, childId);

  // 1) online once, so the app caches the server children list
  // (/home has no top bar, so the connection pill is checked on /settings)
  await page.goto("/settings");
  await expect(page.getByTestId("connection-pill")).toHaveAttribute("data-connection", "online");

  // 2) the backend "goes away"
  await killApi(page);
  await page.reload();
  await expect(page.getByTestId("connection-pill")).toHaveAttribute("data-connection", "offline");
  await page.goto("/home");
  await expect(page).toHaveURL(/\/home$/);

  // fallback path: a bundled story still opens
  await page.getByRole("button", { name: /आज की कहानी पढ़ें/ }).first().click();
  await expect(page).toHaveURL(/\/read\/\d+$/);
  const id = Number(page.url().split("/").pop());
  expect(id).toBeGreaterThanOrEqual(100); // bundled passages (src/data/passages.ts)
  await expect(page.getByRole("button", { name: /शुरू करें/ })).toBeVisible();

  // dashboard explains it needs the server (no blank page, no endless spinner)
  await page.goto("/dashboard");
  await expect(page.getByTestId("dashboard-offline")).toBeVisible();
  await bottomNav(page).getByRole("link", { name: "सेटिंग" }).click();
  await expect(page.getByTestId("srv-backend")).toHaveAttribute("data-dot", "bad");
});

test("first run with no server at all still reaches home", async ({ page }) => {
  await killApi(page);
  await page.goto("/start");
  await expect(page).toHaveURL(/\/welcome$/);
  await page.getByRole("button", { name: /ठीक है, शुरू करें/ }).click();
  const setup = page.getByTestId("setup");
  await setup.getByRole("textbox").fill("अनु");
  await setup.getByRole("button", { name: /आगे/ }).click();
  await setup.getByRole("button", { name: /कक्षा 1/ }).click();
  await setup.getByRole("radio", { name: /हिंदी/ }).first().click();
  await setup.locator(".grid button").first().click();
  // first child → onboarding (works offline too)
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByRole("button", { name: "बाद में जाँचूँगी" }).click();
  await page.getByRole("button", { name: "बाद में", exact: true }).click(); // skip the optional AI downloads
  await page.getByRole("button", { name: /आगे/ }).click();
  await page.getByRole("button", { name: /घर जाएँ/ }).click();
  await expect(page).toHaveURL(/\/home$/);
  await page.getByTestId("bottom-nav").getByRole("link", { name: "सेटिंग" }).click();
  await expect(page.getByTestId("connection-pill")).toHaveAttribute("data-connection", "offline");
});
