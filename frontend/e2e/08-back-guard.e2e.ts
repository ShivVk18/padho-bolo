// "पढ़ना रोकें?" while recording, on the real Next.js router: browser/hardware back and in-app links
// are held until the parent answers; नहीं keeps the reading, हाँ leaves.
import { expect, test } from "@playwright/test";
import { givePrefs, seedChild } from "./helpers";

test("browser back while recording asks first; नहीं stays, हाँ leaves", async ({ page, request }) => {
  const { childId } = await seedChild(request, "मीरा", false);
  await givePrefs(page, childId);
  await page.goto("/home");
  await page.getByRole("button", { name: /आज की कहानी पढ़ें/ }).first().click();
  await expect(page).toHaveURL(/\/read\/\d+$/);
  const readUrl = page.url();
  await expect(page.getByTestId("connection-pill")).toHaveAttribute("data-connection", "online");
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
