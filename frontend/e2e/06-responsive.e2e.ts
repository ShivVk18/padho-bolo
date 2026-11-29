// Responsive web-app shell: navigate via the sidebar on desktop and via the bottom tabs on a phone.
// Also: no bottom nav at ≥ 768px, no visible outline on the page heading after navigation,
// focus ring visible when tabbing, no horizontal page scroll.
import { expect, test, type Page } from "@playwright/test";
import { givePrefs, seedChild } from "./helpers";

async function noSideScroll(page: Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(1);
}

test.describe("desktop 1280×800", () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test("sidebar navigation, top bar, tab titles, keyboard focus", async ({ page, request }) => {
    const { childId } = await seedChild(request, "दिव्या", true);
    await givePrefs(page, childId);
    await page.goto("/home");

    const sidebar = page.getByTestId("sidebar");
    await expect(sidebar).toBeVisible();
    await expect(page.getByTestId("bottom-nav")).toHaveCount(0);
    await expect(page.getByTestId("top-bar")).toBeVisible();
    // the top bar is never clipped
    expect((await page.getByTestId("top-bar").boundingBox())!.y).toBeGreaterThanOrEqual(0);

    for (const [label, path, title] of [
      ["अभ्यास", "/practice", /अभ्यास · पढ़ो बोलो/],
      ["प्रगति", "/dashboard", /प्रगति · पढ़ो बोलो/],
      ["सभी बच्चे", "/dashboard/all", /सभी बच्चे · पढ़ो बोलो/],
      ["सेटिंग", "/settings", /सेटिंग/],
      ["घर", "/home", /पढ़ो बोलो/],
    ] as const) {
      await sidebar.getByRole("link", { name: label, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page).toHaveTitle(title);
      await expect(sidebar.getByRole("link", { name: label, exact: true })).toHaveAttribute("aria-current", "page");
      await noSideScroll(page);
      // the heading that received focus after navigation shows no outline
      const outline = await page.evaluate(() => {
        const a = document.activeElement as HTMLElement | null;
        return a && /^H[1-3]$|^P$/.test(a.tagName) ? getComputedStyle(a).outlineStyle : "none";
      });
      expect(outline).toBe("none");
    }

    // content column is capped at 1200px
    const width = await page.locator("#main > div").first().evaluate((el) => el.getBoundingClientRect().width);
    expect(width).toBeLessThanOrEqual(1200);

    // keyboard: Tab shows a visible focus ring on an interactive element
    await page.keyboard.press("Tab");
    const ring = await page.evaluate(() => {
      const a = document.activeElement as HTMLElement | null;
      return a ? getComputedStyle(a).outlineStyle : "none";
    });
    expect(ring).not.toBe("none");

    // "?" opens the shortcut help; Esc closes it
    await page.locator("body").click({ position: { x: 600, y: 760 } });
    await page.keyboard.press("?");
    await expect(page.getByRole("dialog", { name: /कीबोर्ड शॉर्टकट/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: /कीबोर्ड शॉर्टकट/ })).toHaveCount(0);

    // reading = focus mode: the sidebar collapses to the icon rail
    await sidebar.getByRole("button", { name: "कहानी पढ़ें" }).click();
    await expect(page).toHaveURL(/\/read\/\d+$/);
    await expect(page.getByTestId("icon-rail")).toBeVisible();
    await expect(page.getByTestId("sidebar")).toHaveCount(0);
  });
});

test.describe("tablet 820×1180", () => {
  test.use({ viewport: { width: 820, height: 1180 }, isMobile: false });

  test("icon rail, no bottom tabs", async ({ page, request }) => {
    const { childId } = await seedChild(request, "कबीर", false);
    await givePrefs(page, childId);
    await page.goto("/settings");
    await expect(page.getByTestId("icon-rail")).toBeVisible();
    await expect(page.getByTestId("bottom-nav")).toHaveCount(0);
    await page.getByTestId("icon-rail").getByRole("link", { name: "अभ्यास", exact: true }).click();
    await expect(page).toHaveURL(/\/practice$/);
    await noSideScroll(page);
  });
});

test.describe("phone 360×800", () => {
  test("bottom tab navigation, no sidebar", async ({ page, request }) => {
    const { childId } = await seedChild(request, "सारा", true);
    await givePrefs(page, childId);
    await page.goto("/home");
    const tabs = page.getByTestId("bottom-nav");
    await expect(tabs).toBeVisible();
    await expect(page.getByTestId("sidebar")).toHaveCount(0);
    await expect(page.getByTestId("icon-rail")).toHaveCount(0);
    for (const [label, path] of [
      ["अभ्यास", "/practice"],
      ["प्रगति", "/dashboard"],
      ["सेटिंग", "/settings"],
      ["घर", "/home"],
    ] as const) {
      await tabs.getByRole("link", { name: label }).click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await noSideScroll(page);
    }
  });
});
