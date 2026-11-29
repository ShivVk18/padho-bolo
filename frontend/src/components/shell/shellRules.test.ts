import { backTarget, hasInAppHistory, isKnownPath, normalisePath, parentOf, shellFor, shouldGuardNavigation } from "./shellRules";

describe("back-button fallback", () => {
  it("uses in-app history when the router index is > 0", () => {
    expect(hasInAppHistory({ idx: 2 })).toBe(true);
    expect(hasInAppHistory({ idx: 0 })).toBe(false);
    expect(hasInAppHistory(null)).toBe(false);
    expect(backTarget("/practice", { idx: 1 })).toEqual({ kind: "history" });
  });

  it("otherwise goes to the logical parent from routes.md", () => {
    for (const p of ["/result/12", "/practice", "/dashboard", "/settings", "/children", "/read/5", "/checking/abc", "/nope/x"]) {
      expect(parentOf(p)).toBe("/home");
    }
    expect(parentOf("/dashboard/all")).toBe("/dashboard");
    expect(parentOf("/dashboard/all/")).toBe("/dashboard");
    expect(parentOf("/setup")).toBe("/children");
    expect(backTarget("/dashboard/all", { idx: 0 })).toEqual({ kind: "parent", to: "/dashboard" });
  });
});

describe("shell chrome per route", () => {
  const kids = { hasChildren: true };
  it("hides the bottom nav on reading, checking, welcome, first-run setup and about", () => {
    expect(shellFor("/read/3", kids).bottomNav).toBe(false);
    expect(shellFor("/checking/u-1", kids).bottomNav).toBe(false);
    expect(shellFor("/welcome", kids).bottomNav).toBe(false);
    expect(shellFor("/about", kids)).toMatchObject({ topBar: false, bottomNav: false });
    expect(shellFor("/setup", { hasChildren: false })).toMatchObject({ bottomNav: false, back: false });
    expect(shellFor("/setup", kids)).toMatchObject({ bottomNav: true, back: true });
  });
  it("home has no top bar but the bottom nav; dashboards are wide", () => {
    expect(shellFor("/home", kids)).toMatchObject({ topBar: false, bottomNav: true });
    expect(shellFor("/dashboard/all", kids)).toMatchObject({ topBar: true, bottomNav: true, wide: true });
    expect(shellFor("/result/local-3", kids)).toMatchObject({ topBar: true, bottomNav: true, back: true });
  });
  it("404 shows the top bar only", () => {
    expect(shellFor("/xyz", kids)).toMatchObject({ topBar: true, back: true, bottomNav: false, defaultTitle: "nav_title_notfound" });
  });
  it("normalises paths and knows the route map", () => {
    expect(normalisePath("/padho-bolo/home/", "/padho-bolo/")).toBe("/home");
    expect(isKnownPath("/result/demo-1")).toBe(true);
    expect(isKnownPath("/foo")).toBe(false);
  });
});

test("the back guard lets a reading finish but blocks leaving", () => {
  expect(shouldGuardNavigation("/read/3", "/checking/abc")).toBe(false);
  expect(shouldGuardNavigation("/read/3", "/result/9")).toBe(false);
  expect(shouldGuardNavigation("/read/3", "/home")).toBe(true);
  expect(shouldGuardNavigation("/read/3", "/read/3")).toBe(false);
});
