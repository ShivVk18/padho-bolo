import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // generated: E2E builds, the Serwist service worker, Playwright output
    ".next-e2e*/**",
    "public/sw.js",
    "public/swe-worker-*.js",
    "test-results/**",
    "playwright-report/**",
  ]),
]);

export default eslintConfig;
