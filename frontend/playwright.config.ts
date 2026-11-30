// Playwright E2E against a production build (`next build` + `next start`).
//  - "backend" project: the real FastAPI backend with ASR_MOCK=1 (scripted transcripts, no Whisper) on a
//    fresh SQLite file; Next.js rewrites /api (incl. the live-reading WebSocket) to it, as in the
//    one-container deploy (NEXT_PUBLIC_API_URL=/ + BACKEND_URL).
//  - "browser" project: a second build with no backend at all (the Vercel default): Browser mode.
//   npm run e2e                     (builds both, starts all three servers)
//   E2E_PYTHON=python npm run e2e   (CI: backend deps installed globally)
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

const BACKEND_PORT = Number(process.env.E2E_BACKEND_PORT ?? 8104);
const FRONTEND_PORT = Number(process.env.E2E_FRONTEND_PORT ?? 5104);
const BROWSER_PORT = Number(process.env.E2E_BROWSER_PORT ?? 5105);
const DB = process.env.E2E_DB ?? "/tmp/padho-a4.db";
const PY = process.env.E2E_PYTHON ?? (existsSync("../backend/.venv/bin/python") ? ".venv/bin/python" : "python");
const CI = !!process.env.CI;

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts", // not *.spec.ts, so Vitest never picks these up
  fullyParallel: false,
  workers: 1, // one shared backend DB; specs run in file order
  retries: CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // locally, keep traces/screenshots out of the repo; CI uploads ./test-results
  outputDir: CI ? "test-results" : join(tmpdir(), "padho-e2e-results"),
  reporter: CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${FRONTEND_PORT}`,
    ...devices["Pixel 5"],
    viewport: { width: 360, height: 800 },
    browserName: "chromium",
    locale: "hi-IN",
    permissions: ["microphone"],
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // --mute-audio: the app speaks every screen aloud; tests must not talk through the developer's speakers.
    launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--mute-audio"] },
  },
  projects: [
    { name: "backend", testIgnore: "**/browser-*.e2e.ts" },
    { name: "browser", testMatch: "**/browser-*.e2e.ts", use: { baseURL: `http://localhost:${BROWSER_PORT}` } },
  ],
  webServer: [
    {
      command: `rm -f ${DB} && ${PY} -m uvicorn app.main:app --host 127.0.0.1 --port ${BACKEND_PORT}`,
      cwd: "../backend",
      url: `http://127.0.0.1:${BACKEND_PORT}/api/health`,
      env: {
        ASR_MOCK: "1",
        ASR_PRELOAD: "false",
        LLM_ENABLED: "false",
        DATABASE_URL: `sqlite:///${DB}`,
      },
      reuseExistingServer: !CI,
      timeout: 60_000,
    },
    {
      command: `next build --webpack && next start -p ${FRONTEND_PORT}`,
      url: `http://localhost:${FRONTEND_PORT}`,
      env: {
        NEXT_DIST_DIR: ".next-e2e",
        NEXT_PUBLIC_API_URL: "/",
        BACKEND_URL: `http://127.0.0.1:${BACKEND_PORT}`,
      },
      reuseExistingServer: !CI,
      timeout: 300_000,
    },
    {
      command: `next build --webpack && next start -p ${BROWSER_PORT}`,
      url: `http://localhost:${BROWSER_PORT}`,
      env: { NEXT_DIST_DIR: ".next-e2e-browser", NEXT_PUBLIC_API_URL: "" },
      reuseExistingServer: !CI,
      timeout: 300_000,
    },
  ],
});
