// Unit + component tests (jsdom). "@/lib/router" is swapped for a react-router adapter so screens
// render on an in-memory router exactly as before the Next.js migration.
import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^@\/lib\/router$/, replacement: r("./src/test/router-adapter.tsx") },
      { find: /^@contracts\//, replacement: r("../contracts/") },
      { find: /^@\//, replacement: r("./src/") },
    ],
  },
  define: {
    // Unit tests talk to a (mocked) same-origin backend at /api, like the Vite build did.
    "process.env.NEXT_PUBLIC_API_URL": JSON.stringify("/"),
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    css: false,
  },
});
