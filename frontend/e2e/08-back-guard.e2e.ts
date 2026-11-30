// "पढ़ना रोकें?" while recording, on the real Next.js router: browser/hardware back and in-app links
// are held until the parent answers (readings use the scripted voice, e2e/helpers.ts); नहीं keeps the reading, हाँ leaves.
import { expect, test } from "@playwright/test";
import { fakeSpeech, setupChild } from "./helpers";

test("browser back while recording asks first; नहीं stays, हाँ leaves", async ({ page }) => {
  await fakeSpeech(page);
  await setupChild(page, "मीरा");
  await page.goto("/home");
  await page.getByRole("button", { name: /आज की कहानी पढ़ें/ }).first().click();
  await expect(page).toHaveURL(/\/read\/\d+$/);
  const readUrl = page.url();
  await page.getByRole("button", { name: /शुरू करें/ }).click();
  await expect(page.getByRole("button", { name: /रुकें/ })).toBeVisible({ timeout: 15_000 });

  // browser back → held, dialog
  await page.goBack({ waitUntil: "commit" }).catch(() => {});
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("पढ़ना रोकें?");
  await expect(page).toHaveURL(readUrl);
  await dialog.getByRole("button", { name: /नहीं/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(readUrl);
  await expect(page.getByRole("button", { name: /रुकें/ })).toBeVisible();

  // top-bar back → dialog → हाँ → home
  await page.getByTestId("back-button").click();
  await expect(page.getByRole("alertdialog")).toContainText("पढ़ना रोकें?");
  await page.getByRole("alertdialog").getByRole("button", { name: /हाँ/ }).click();
  await expect(page).toHaveURL(/\/home$/);
});

async function startReading(page: import("@playwright/test").Page, name: string) {
  await fakeSpeech(page);
  await setupChild(page, name);
  await page.goto("/home");
  await page.getByRole("button", { name: /आज की कहानी पढ़ें/ }).first().click();
  await expect(page).toHaveURL(/\/read\/\d+$/);
  const readUrl = page.url();
  await page.getByRole("button", { name: /शुरू करें/ }).click();
  await expect(page.getByRole("button", { name: /रुकें/ })).toBeVisible({ timeout: 15_000 });
  return readUrl;
}

test("browser back while recording → हाँ really leaves (even on a slow phone)", async ({ page }) => {
  // Slow history traversal, like a busy phone: the approved step must not be blocked again.
  await page.addInitScript(() => {
    const go = history.go.bind(history);
    history.go = (d?: number) => void setTimeout(() => go(d), 40);
  });
  await startReading(page, "तारा");
  await page.goBack({ waitUntil: "commit" }).catch(() => {});
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("पढ़ना रोकें?");
  await dialog.getByRole("button", { name: /हाँ/ }).click();
  await expect(page).toHaveURL(/\/home$/);
  await page.waitForTimeout(500);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(page).toHaveURL(/\/home$/);
});

test.describe("desktop", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("browser forward while recording is held too; नहीं keeps URL and screen together", async ({ page }) => {
    await fakeSpeech(page);
    await setupChild(page, "गीता");
    await page.goto("/home");
    await page.getByRole("button", { name: /आज की कहानी पढ़ें/ }).first().click();
    await expect(page).toHaveURL(/\/read\/\d+$/);
    const readUrl = page.url();
    // in-app: read → settings (sidebar), then browser back → read; forward now leads to settings
    await page.getByRole("navigation").getByRole("link", { name: /सेटिंग/ }).first().click();
    await expect(page).toHaveURL(/\/settings$/);
    await page.goBack();
    await expect(page).toHaveURL(readUrl);
      await page.getByRole("button", { name: /शुरू करें/ }).click();
    await expect(page.getByRole("button", { name: /रुकें/ })).toBeVisible({ timeout: 15_000 });

    await page.goForward({ waitUntil: "commit" }).catch(() => {});
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText("पढ़ना रोकें?");
    await expect(page).toHaveURL(readUrl);
    await dialog.getByRole("button", { name: /नहीं/ }).click();
    await expect(page).toHaveURL(readUrl);
    await expect(page.getByRole("button", { name: /रुकें/ })).toBeVisible();

    // a later back is not swallowed: it asks again
    await page.goBack({ waitUntil: "commit" }).catch(() => {});
    await expect(page.getByRole("alertdialog")).toContainText("पढ़ना रोकें?");
    await page.getByRole("alertdialog").getByRole("button", { name: /हाँ/ }).click();
    await expect(page).toHaveURL(/\/home$/);
  });
});

test("top-bar back never leaves the app after arriving from another site", async ({ page }) => {
  await page.goto("/home?demo=1");
  await page.getByTestId("bottom-nav").getByRole("link", { name: "प्रगति" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto("data:text/html,<p>elsewhere</p>");
  await page.goto("/dashboard/all?demo=1");
  await page.getByTestId("back-button").click();
  await expect(page).toHaveURL(/\/dashboard(\?|$)/);
});

test("/?demo=0 stays on the landing page", async ({ page }) => {
  await page.goto("/?demo=0");
  await expect(page).toHaveURL(/\/\?demo=0$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/reading coach/i);
});
