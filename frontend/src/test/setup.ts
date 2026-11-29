import "@testing-library/jest-dom/vitest";
import "fake-indexeddb/auto";

// jsdom lacks IntersectionObserver (used by framer-motion whileInView / useInView).
// Report every element as visible so scroll-reveal content renders in tests.
if (!("IntersectionObserver" in globalThis)) {
  class IO {
    private cb: IntersectionObserverCallback;
    constructor(cb: IntersectionObserverCallback) {
      this.cb = cb;
    }
    observe(target: Element) {
      this.cb([{ isIntersecting: true, intersectionRatio: 1, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
    }
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  }
  (globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver = IO;
}

// v4 accounts: never leak a logged-in parent from one test into the next.
import { useAuth } from "@/lib/auth";
afterEach(() => useAuth.getState().clear());
