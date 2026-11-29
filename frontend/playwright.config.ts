// Playwright mobile E2E (Agent 4). Runs the real backend with ASR_MOCK=1 (scripted transcripts, no Whisper)
// on a fresh SQLite file, plus Vite proxying /api (incl. the WebSocket) to it.
//   npm run e2e                 (starts both servers)
//   E2E_PYTHON=python npm run e2e   (CI: backend deps installed globally)
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

const BACKEND_PORT = Number(process.env.E2E_BACKEND_PORT ?? 8104);
const FRONTEND_PORT = Number(process.env.E2E_FRONTEND_PORT ?? 5104);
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
  projects: [{ name: "mobile-chromium" }],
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
      // --mode e2e: Vite refuses a 2nd dev server for the same root+mode (other dev servers may be running)
      command: `npx vite --port ${FRONTEND_PORT} --strictPort --mode e2e`,
      url: `http://localhost:${FRONTEND_PORT}`,
      env: { VITE_PROXY_TARGET: `http://127.0.0.1:${BACKEND_PORT}` },
      reuseExistingServer: !CI,
      timeout: 60_000,
    },
  ],
});
