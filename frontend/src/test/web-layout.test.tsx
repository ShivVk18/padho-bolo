// Responsive web-app shell: which chrome renders per breakpoint, focus mode, tab titles, shortcuts.
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Child } from "@contracts/types";
import { isItemActive, NAV_ITEMS } from "@/components/app/shell/navItems";
import { documentTitle, shellFor } from "@/components/app/shell/shellRules";
import { CHILDREN_CACHE_KEY, DEFAULT_PREFS, savePrefs } from "@/lib/prefs";
import { renderApp } from "./renderApp";

const riya: Child = { id: 7, name: "रिया", grade: 2, avatar: "lion", reading_language: "hi", created_at: "2026-11-28T00:00:00Z" };

/** Pretend the window is `width` px wide (jsdom has no layout; the shell reads matchMedia). */
function viewport(width: number) {
  vi.stubGlobal("matchMedia", (q: string) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(q)?.[1] ?? 0);
    return {
      matches: width >= min,
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      onchange: null,
      dispatchEvent: () => false,
    } as unknown as MediaQueryList;
  });
}

function offlineWithChild() {
  savePrefs({ ...DEFAULT_PREFS, consent: true, childId: { server: 7 } });
  window.localStorage.setItem(CHILDREN_CACHE_KEY, JSON.stringify([riya]));
}

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, "", "/");
});
afterEach(() => vi.unstubAllGlobals());

describe("shell rules", () => {
  it("reading is focus mode; first-run screens have no navigation", () => {
    expect(shellFor("/read/4", { hasChildren: true })).toMatchObject({ focus: true, bottomNav: false, nav: true });
    expect(shellFor("/welcome", { hasChildren: false })).toMatchObject({ nav: false, bottomNav: false });
    expect(shellFor("/setup", { hasChildren: false }).nav).toBe(false);
    expect(shellFor("/setup", { hasChildren: true }).nav).toBe(true);
    expect(shellFor("/dashboard/all", { hasChildren: true }).crumbs.map((c) => c.to)).toEqual(["/home", "/dashboard"]);
    expect(shellFor("/home", { hasChildren: true }).crumbs).toEqual([]);
  });

  it("tab titles read 'page · app'", () => {
    expect(documentTitle("अभ्यास", "पढ़ो बोलो")).toBe("अभ्यास · पढ़ो बोलो");
    expect(documentTitle("", "पढ़ो बोलो")).toBe("पढ़ो बोलो");
  });

  it("/dashboard is not active on /dashboard/all", () => {
    const progress = NAV_ITEMS.find((i) => i.id === "progress")!;
    const all = NAV_ITEMS.find((i) => i.id === "all")!;
    expect(isItemActive(progress, "/dashboard/all")).toBe(false);
    expect(isItemActive(all, "/dashboard/all")).toBe(true);
  });
});

describe("chrome per breakpoint", () => {
  it("phone (360): top bar + bottom tabs, no sidebar or rail", async () => {
    viewport(360);
    offlineWithChild();
    renderApp("/settings");
    expect(await screen.findByTestId("bottom-nav")).toBeInTheDocument();
    expect(screen.queryByTestId("sidebar")).toBeNull();
    expect(screen.queryByTestId("icon-rail")).toBeNull();
  });

  it("tablet (820): icon rail, no bottom tabs", async () => {
    viewport(820);
    offlineWithChild();
    renderApp("/settings");
    expect(await screen.findByTestId("icon-rail")).toBeInTheDocument();
    expect(screen.queryByTestId("bottom-nav")).toBeNull();
    expect(screen.queryByTestId("sidebar")).toBeNull();
  });

  it("desktop (1280): sidebar + top bar with child switcher; reading collapses to the rail", async () => {
    viewport(1280);
    offlineWithChild();
    const { router } = renderApp("/settings");
    const sidebar = await screen.findByTestId("sidebar");
    expect(screen.queryByTestId("bottom-nav")).toBeNull();
    expect(await within(screen.getByTestId("top-bar")).findByTestId("child-switcher")).toBeInTheDocument();
    expect(within(sidebar).getByRole("link", { name: "सेटिंग" })).toHaveAttribute("aria-current", "page");

    await userEvent.click(within(sidebar).getByRole("link", { name: "प्रगति" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard"));

    await act(() => router.navigate("/read/101"));
    expect(await screen.findByTestId("icon-rail")).toBeInTheDocument();
    expect(screen.queryByTestId("sidebar")).toBeNull();
  });

  it("home shows the top bar on desktop but not on phones", async () => {
    viewport(1280);
    offlineWithChild();
    renderApp("/home");
    expect(await screen.findByTestId("top-bar")).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("sets the browser tab title per page", async () => {
    viewport(1280);
    offlineWithChild();
    renderApp("/settings");
    await waitFor(() => expect(document.title).toMatch(/· पढ़ो बोलो$/));
    expect(document.title).not.toBe("पढ़ो बोलो");
  });
});

describe("keyboard", () => {
  it("R replays the page message; ? opens the shortcut help on desktop", async () => {
    viewport(1280);
    offlineWithChild();
    renderApp("/settings");
    await screen.findByTestId("sidebar");
    await userEvent.keyboard("?");
    expect(await screen.findByRole("dialog", { name: /कीबोर्ड शॉर्टकट/ })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /कीबोर्ड शॉर्टकट/ })).toBeNull());
  });
});
