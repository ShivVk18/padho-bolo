// First run on a 360×800 phone, Next.js only (data in IndexedDB): landing → consent → setup → onboarding →
// home → read (scripted voice) → result with Gemini-phrased feedback (fake LLM) → dashboard → practice → settings.
import { expect, test } from "@playwright/test";
import { bottomNav, fakeSpeech } from "./helpers";

test("first run → read → result → dashboard → practice → settings", async ({ page }) => {
  await fakeSpeech(page);
  const apiCalls: string[] = [];
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.pathname.startsWith("/api/") && !u.pathname.startsWith("/api/ai/")) apiCalls.push(u.pathname);
  });

  await test.step("landing → 'Try the demo' → consent", async () => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/reading coach/i);
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Try the demo" }).click();
    await expect(page).toHaveURL(/\/welcome$/);
    await page.getByRole("button", { name: /ठीक है, शुरू करें/ }).click();
  });

  await test.step("setup a child → onboarding (mic check, AI offer, tour) → home", async () => {
    await expect(page).toHaveURL(/\/setup$/);
    const setup = page.getByTestId("setup");
    await setup.getByRole("textbox").fill("रिया");
    await setup.getByRole("button", { name: /आगे/ }).click();
    await setup.getByRole("button", { name: /कक्षा 1/ }).click();
    await setup.getByRole("radio", { name: /हिंदी/ }).first().click();
    await setup.locator(".grid button").first().click();
    await expect(page).toHaveURL(/\/onboarding$/);
    await page.getByRole("button", { name: "बाद में जाँचूँगी" }).click();
    await expect(page.getByTestId("onb-ai")).toBeVisible();
    await page.getByRole("button", { name: "बाद में", exact: true }).click();
    await expect(page.getByTestId("onb-tour")).toBeVisible();
    await page.getByRole("button", { name: /आगे/ }).click();
    await page.getByRole("button", { name: /घर जाएँ/ }).click();
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByTestId("connection-pill").first()).toContainText("इसी फ़ोन पर");
  });

  let resultUrl = "";
  await test.step("read a story (with a few mistakes); Gemini phrases the feedback", async () => {
    await page.evaluate(() => ((window as unknown as { __pbSkip: number }).__pbSkip = 4));
    await page.getByRole("button", { name: /आज की कहानी पढ़ें/ }).first().click();
    await expect(page).toHaveURL(/\/read\/\d+$/);
    await page.getByRole("button", { name: /शुरू करें/ }).click();
    await expect(page.getByRole("button", { name: /रुकें/ })).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(3500);
    await page.getByRole("button", { name: /रुकें/ }).click();
    await expect(page).toHaveURL(/\/result\/local-\d+$/, { timeout: 30_000 });
    await expect(page.getByTestId("result")).toBeVisible();
    await expect(page.getByTestId("result")).toContainText("शाबाश! आज बच्चे ने");
    resultUrl = page.url();
  });

  await test.step("back button and browser back go home", async () => {
    await page.getByTestId("back-button").click();
    await expect(page).toHaveURL(/\/home$/);
    await page.goForward();
    await expect(page).toHaveURL(resultUrl);
    await page.goBack();
    await expect(page).toHaveURL(/\/home$/);
  });

  await test.step("dashboard shows the reading", async () => {
    await bottomNav(page).getByRole("link", { name: "प्रगति" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByTestId("health-ring")).toBeVisible();
    await expect(page.getByTestId("recent-attempts").getByRole("link")).toHaveCount(1);
  });

  await test.step("practise a tricky word (counted on this device)", async () => {
    await page.getByTestId("difficult-words").getByRole("button", { name: /अभ्यास करें/ }).click();
    await expect(page).toHaveURL(/\/practice$/);
    await expect(page.getByTestId("practice-session")).toBeVisible();
    await page.evaluate(() => ((window as unknown as { __pbSkip: number }).__pbSkip = 0));
    await page.getByRole("button", { name: /बटन दबाकर शब्द बोलो/ }).click();
    await expect(page.getByTestId("tick")).toBeVisible({ timeout: 20_000 });
  });

  await test.step("settings: Gemini wording is on", async () => {
    await bottomNav(page).getByRole("link", { name: "सेटिंग" }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByTestId("ai-cloud")).toHaveAttribute("data-state", "on");
  });

  // Next.js only: the only server calls are the optional AI routes.
  expect(apiCalls.filter((p) => p !== "/api/frontend-health")).toEqual([]);
});
