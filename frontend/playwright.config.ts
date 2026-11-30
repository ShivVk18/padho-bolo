// Playwright E2E against a production build (`next build` + `next start`) of the Next.js-only app.
// Readings use a scripted SpeechRecognition (e2e/helpers.ts fakeSpeech); AI wording uses a fake
// OpenAI-compatible server standing in for Gemini (e2e/fake-llm.mjs).
//   npm run e2e
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 5104);
const LLM_PORT = Number(process.env.E2E_LLM_PORT ?? 8199);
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
    baseURL: `http://localhost:${PORT}`,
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
      command: `node e2e/fake-llm.mjs ${LLM_PORT}`,
      url: `http://127.0.0.1:${LLM_PORT}/`,
      reuseExistingServer: !CI,
    },
    {
      command: `next build --webpack && next start -p ${PORT}`,
      url: `http://localhost:${PORT}`,
      env: {
        NEXT_DIST_DIR: ".next-e2e",
        LLM_API_KEY: "e2e-fake-key",
        LLM_BASE_URL: `http://127.0.0.1:${LLM_PORT}`,
        LLM_MODEL: "fake",
      },
      reuseExistingServer: !CI,
      timeout: 300_000,
    },
  ],
});
