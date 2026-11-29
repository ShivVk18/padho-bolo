import { testHealth } from "@/test/fixtures";
import { decideMode, isDemoUrl, storageScope } from "./mode";

const ok = (whisper: "ready" | "loading" | "error") => ({ kind: "ok", health: testHealth({ whisper }) }) as const;

describe("decideMode", () => {
  it("demo wins over everything", () => {
    expect(decideMode({ demo: true, health: ok("ready"), preferBrowser: false })).toBe("demo");
    expect(decideMode({ demo: true, health: { kind: "unreachable" }, preferBrowser: false })).toBe("demo");
  });
  it("uses the server only when whisper is ready", () => {
    expect(decideMode({ demo: false, health: ok("ready"), preferBrowser: false })).toBe("server");
  });
  it("waits while whisper loads, unless the user picks the phone fallback", () => {
    expect(decideMode({ demo: false, health: ok("loading"), preferBrowser: false })).toBe("waiting");
    expect(decideMode({ demo: false, health: ok("loading"), preferBrowser: true })).toBe("browser");
  });
  it("falls back to the browser when unreachable or whisper errored", () => {
    expect(decideMode({ demo: false, health: { kind: "unreachable" }, preferBrowser: false })).toBe("browser");
    expect(decideMode({ demo: false, health: ok("error"), preferBrowser: false })).toBe("browser");
  });
  it("is 'checking' before the first health check", () => {
    expect(decideMode({ demo: false, health: { kind: "unknown" }, preferBrowser: false })).toBe("checking");
  });
});

test("isDemoUrl / storageScope", () => {
  expect(isDemoUrl("?demo=1")).toBe(true);
  expect(isDemoUrl("?x=2&demo")).toBe(true);
  expect(isDemoUrl("?demo=0")).toBe(false);
  expect(isDemoUrl("")).toBe(false);
  expect(storageScope("server")).toBe("server");
  expect(storageScope("browser")).toBe("local");
  expect(storageScope("waiting")).toBe("local");
  expect(storageScope("demo")).toBe("demo");
});
