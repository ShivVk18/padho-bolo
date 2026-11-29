// The landing page is the front door at `/` and must never disappear behind the app shell again.
import { expect, test } from "@playwright/test";
import { givePrefs, newParent, seedChild } from "./helpers";

const APP_CHROME = ["sidebar", "icon-rail", "top-bar", "bottom-nav"];

for (const viewport of [
  { width: 360, height: 800 },
  { width: 1280, height: 800 },
]) {
  test(`/ shows the landing page, never the app shell (${viewport.width}px)`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/reading coach/i);
    await expect(page).toHaveTitle("पढ़ो बोलो — Padho Bolo");
    for (const id of APP_CHROME) await expect(page.getByTestId(id)).toHaveCount(0);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(over).toBeLessThanOrEqual(1);
  });
}

test("'Try the demo' enters the app per state: /register → /welcome → /setup → /home", async ({ page, request }) => {
  const cta = () => page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Try the demo" });
  // fresh visitor (not logged in) → create an account
  await page.goto("/");
  await cta().click();
  await expect(page).toHaveURL(/\/register$/);
  // logged in, no consent yet → /welcome
  const who = await newParent(request);
  const auth = JSON.stringify({ token: who.token, user: who.user });
  await page.evaluate((a) => localStorage.setItem("padho-bolo:auth", a), auth);
  await page.goto("/");
  await cta().click();
  await expect(page).toHaveURL(/\/welcome$/);
  // consent given, no child yet → /setup
  await page.evaluate(() => localStorage.setItem("padho-bolo:prefs", JSON.stringify({ lang: "hi", rate: 1, consent: true, childId: {} })));
  await page.goto("/");
  await cta().click();
  await expect(page).toHaveURL(/\/setup$/);
  // with a child → /home
  const { childId } = await seedChild(request, "तारा", false, who);
  await page.evaluate((id) => localStorage.setItem("padho-bolo:prefs", JSON.stringify({ lang: "hi", rate: 1, consent: true, childId: { server: id } })), childId);
  await page.goto("/");
  await cta().click();
  await expect(page).toHaveURL(/\/home$/);
  // browser back from /home returns to the landing page
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/reading coach/i);
});

test("/about redirects to /", async ({ page }) => {
  await page.goto("/about");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/reading coach/i);
});

test("'About Padho Bolo' in the app opens the landing page (desktop sidebar + phone settings)", async ({ page, request }) => {
  const { childId } = await seedChild(request, "निधि", false);
  await givePrefs(page, childId);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/home");
  await page.getByTestId("sidebar").getByTestId("about-link").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId("sidebar")).toHaveCount(0);

  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/settings");
  await page.getByTestId("about-link").click();
  await expect(page).toHaveURL(/\/$/);
});

test("landing nav links scroll to their sections; mobile menu works", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await page.getByTestId("landing-menu-button").click();
  await page.locator("#landing-menu").getByRole("link", { name: "How it works" }).click();
  await expect(page).toHaveURL(/#how-it-works$/);
  await expect(page.locator("#how-it-works")).toBeInViewport();
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const [name, id] of [["Impact", "impact"], ["Privacy", "privacy"]] as const) {
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name }).click();
    await expect(page.locator(`#${id}`)).toBeInViewport();
  }
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "GitHub" })).toHaveAttribute("href", /github\.com/);
  // "Watch" opens the scripted demo inside the app (no backend needed)
  await page.goto("/");
  await page.getByRole("link", { name: /watch 2-min video/i }).click();
  await expect(page).toHaveURL(/\/home\?demo=1$/);
  await expect(page.getByTestId("connection-pill")).toHaveAttribute("data-connection", "demo");
});
