// Shared E2E helpers for the Next.js-only app (everything is stored in the browser).
import { expect, type Page } from "@playwright/test";

/**
 * A scripted SpeechRecognition (Chrome's Web Speech API is not available headless): when the app starts
 * listening, it "reads" the passage on screen word by word. `window.__pbSkip = n` drops every n-th word
 * (so the reading has mistakes and practice words).
 */
export async function fakeSpeech(page: Page): Promise<void> {
  await page.addInitScript(() => {
    type Handler = ((e: unknown) => void) | null;
    class FakeRecognition {
      lang = "hi-IN";
      continuous = true;
      interimResults = true;
      maxAlternatives = 1;
      onresult: Handler = null;
      onerror: Handler = null;
      onend: (() => void) | null = null;
      private timer: ReturnType<typeof setInterval> | undefined;
      private static said = 0;
      start() {
        const w = window as unknown as { __pbSkip?: number };
        // The passage renders one <span> per word (no text spaces between them).
        const spans = [...document.querySelectorAll('[data-testid="live-passage"] span')].map((el) => el.textContent ?? "");
        const text = spans.length ? spans.join(" ") : (document.querySelector('[data-testid="practice-word"]')?.textContent ?? "");
        const words = text.replace(/[।,?!.]/g, " ").split(/\s+/).filter(Boolean);
        const results: { isFinal: boolean; 0: { transcript: string; confidence: number }; length: number }[] = [];
        let i = FakeRecognition.said;
        setTimeout(() => {
          this.timer = setInterval(() => {
            if (i >= words.length) return clearInterval(this.timer);
            const word = words[i++];
            FakeRecognition.said = i;
            if (w.__pbSkip && i % w.__pbSkip === 0) return;
            results.push({ isFinal: true, 0: { transcript: word, confidence: 0.9 }, length: 1 });
            this.onresult?.({ resultIndex: results.length - 1, results });
          }, 60);
        }, 200);
      }
      stop() {
        clearInterval(this.timer);
        FakeRecognition.said = 0;
        setTimeout(() => this.onend?.(), 10);
      }
      abort() {
        this.stop();
      }
    }
    (window as unknown as Record<string, unknown>).SpeechRecognition = FakeRecognition;
    (window as unknown as Record<string, unknown>).webkitSpeechRecognition = FakeRecognition;
  });
}

/** Consent → setup a child (grade, Hindi, first avatar) → onboarding skipped → /home. */
export async function setupChild(page: Page, name = "अनु", grade = 1): Promise<void> {
  await page.goto("/start");
  await expect(page).toHaveURL(/\/welcome$/);
  await page.getByRole("button", { name: /ठीक है, शुरू करें/ }).click();
  await addChild(page, name, grade);
}

/** On /setup: name → grade → Hindi → avatar; finishes onboarding if it appears. */
export async function addChild(page: Page, name: string, grade = 1): Promise<void> {
  await expect(page).toHaveURL(/\/setup$/);
  const setup = page.getByTestId("setup");
  await setup.getByRole("textbox").fill(name);
  await setup.getByRole("button", { name: /आगे/ }).click();
  await setup.getByRole("button", { name: new RegExp(`कक्षा ${grade}`) }).click();
  await setup.getByRole("radio", { name: /हिंदी/ }).first().click();
  await setup.locator(".grid button").first().click();
  await expect(page).toHaveURL(/\/(onboarding|home)$/);
  if (page.url().endsWith("/onboarding")) await page.goto("/home");
  await expect(page).toHaveURL(/\/home$/);
}

/** From /home: start today's story, let the fake voice read it, stop → result. Returns the result URL. */
export async function readStory(page: Page): Promise<string> {
  await page.getByRole("button", { name: /आज की कहानी पढ़ें/ }).first().click();
  await expect(page).toHaveURL(/\/read\/\d+$/);
  await page.getByRole("button", { name: /शुरू करें/ }).click();
  await expect(page.getByRole("button", { name: /रुकें/ })).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(3500);
  await page.getByRole("button", { name: /रुकें/ }).click();
  await expect(page).toHaveURL(/\/result\/[^/]+$/, { timeout: 30_000 });
  await expect(page.getByTestId("result")).toBeVisible();
  return page.url();
}

export function bottomNav(page: Page) {
  return page.getByTestId("bottom-nav");
}
