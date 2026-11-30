// First run, end to end on a 360×800 phone: landing → register → consent → setup → onboarding → home → read (live) → result → back →
// dashboard → practice → settings. Backend runs with ASR_MOCK=1 (scripted, deterministic transcripts).
import { expect, test } from "@playwright/test";
import { bottomNav } from "./helpers";

test("first run → register → read → result → dashboard → practice → settings", async ({ page }) => {
  await test.step("landing page → 'Try the demo' → create an account", async () => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/reading coach/i);
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Try the demo" }).click();
    await expect(page).toHaveURL(/\/register$/);
    await page.getByLabel("आपका नाम").fill("सुनीता");
    await page.getByLabel("फ़ोन नंबर या ईमेल").fill(`first-run-${Date.now()}@example.org`);
    await page.getByLabel("पासवर्ड").fill("first-run-pass-1");
    await page.getByRole("button", { name: /खाता बनाएँ/ }).click();
  });

  await test.step("consent on /welcome", async () => {
    await expect(page).toHaveURL(/\/welcome$/);
    await page.getByRole("button", { name: /ठीक है, शुरू करें/ }).click();
  });

  await test.step("setup a child → onboarding (mic check, tour) → home", async () => {
    await expect(page).toHaveURL(/\/setup$/);
    const setup = page.getByTestId("setup");
    await setup.getByRole("textbox").fill("रिया");
    await setup.getByRole("button", { name: /आगे/ }).click();
    await setup.getByRole("button", { name: /कक्षा 2/ }).click();
    await setup.getByRole("radio", { name: /हिंदी/ }).first().click();
    // avatar grid: any avatar finishes setup
    await setup.locator(".grid button").first().click();
    await expect(page).toHaveURL(/\/onboarding$/);
    await expect(page.getByTestId("onb-mic")).toBeVisible();
    await page.getByRole("button", { name: "बाद में जाँचूँगी" }).click(); // the fake mic is a quiet tone
    // optional in-browser AI downloads (Whisper / Gemma) — offered, skipped here
    await expect(page.getByTestId("onb-ai")).toBeVisible();
    await expect(page.getByTestId("ai-asr")).toBeVisible();
    await expect(page.getByTestId("ai-llm")).toBeVisible();
    await page.getByRole("button", { name: "बाद में", exact: true }).click();
    await expect(page.getByTestId("onb-tour")).toBeVisible();
    await page.getByRole("button", { name: /आगे/ }).click();
    await expect(page.getByTestId("onb-done")).toBeVisible();
    await page.getByRole("button", { name: /घर जाएँ/ }).click();
    await expect(page).toHaveURL(/\/home$/);
  });

  let resultUrl = "";
  await test.step("read a story with the fake mic", async () => {
    await page.getByRole("button", { name: /आज की कहानी पढ़ें/ }).first().click();
    await expect(page).toHaveURL(/\/read\/\d+$/);
    await expect(page.getByTestId("connection-pill")).toHaveAttribute("data-connection", "online");
    await page.getByRole("button", { name: /शुरू करें/ }).click();
    await page.waitForTimeout(3500); // let a few live ticks happen
    await page.getByRole("button", { name: /रुकें/ }).click();
    await expect(page).toHaveURL(/\/result\/\d+$/, { timeout: 30_000 });
    await expect(page.getByTestId("result")).toBeVisible();
    resultUrl = page.url();
  });

  await test.step("back button and browser back go home, never to the spinner", async () => {
    await page.getByTestId("back-button").click();
    await expect(page).toHaveURL(/\/home$/);
    await page.goForward();
    await expect(page).toHaveURL(resultUrl);
    await page.goBack();
    await expect(page).toHaveURL(/\/home$/);
  });

  await test.step("dashboard shows the attempt", async () => {
    await bottomNav(page).getByRole("link", { name: "प्रगति" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByTestId("health-ring")).toBeVisible();
    const recent = page.getByTestId("recent-attempts").getByRole("link");
    await expect(recent).toHaveCount(1);
    await expect(recent.first()).toHaveAttribute("href", new URL(resultUrl).pathname);
  });

  await test.step("practise a tricky word", async () => {
    await page.getByTestId("difficult-words").getByRole("button", { name: /अभ्यास करें/ }).click();
    await expect(page).toHaveURL(/\/practice$/);
    await expect(page.getByTestId("practice-session")).toBeVisible();
    await page.getByRole("button", { name: /बटन दबाकर शब्द बोलो/ }).click();
    await page.waitForTimeout(1200);
    const stop = page.getByRole("button", { name: "रुको" });
    if (await stop.isVisible()) await stop.click();
    // ASR_MOCK "word" mode: practice is always correct
    await expect(page.getByTestId("tick")).toBeVisible({ timeout: 20_000 });
  });

  await test.step("settings shows server status", async () => {
    await bottomNav(page).getByRole("link", { name: "सेटिंग" }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByTestId("srv-backend")).toHaveAttribute("data-dot", "ok");
    await expect(page.getByTestId("srv-mock")).toBeVisible();
  });
});
