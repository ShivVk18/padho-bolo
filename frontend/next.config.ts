import path from "node:path";
import type { NextConfig } from "next";
import withSerwistInit from "@serwist/next";

// Padho Bolo is a Next.js-only app: pages + a few route handlers (app/api/ai/* for optional Gemini
// wording). Everything else (scoring, speech, storage in IndexedDB) runs in the browser.

const withSerwist = withSerwistInit({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  // No service worker in dev (stale bundles while you edit), nor in E2E builds (two builds side by
  // side would overwrite each other's public/sw.js).
  disable: process.env.NODE_ENV !== "production" || !!process.env.NEXT_DIST_DIR,
  register: true,
  reloadOnOnline: false,
});

const nextConfig: NextConfig = {
  // E2E builds go to their own folder.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Docker sets NEXT_OUTPUT=standalone (node server.js); Vercel and `next start` use the normal output.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  reactStrictMode: true,
  poweredByHeader: false,
  outputFileTracingRoot: __dirname,
  // Transformers.js: Node-only backends must never reach the browser bundle.
  // kokoro-js (server TTS) and its own transformers/onnxruntime-node copy stay unbundled.
  serverExternalPackages: ["sharp", "onnxruntime-node", "kokoro-js", "phonemizer"],
  // The TTS route loads the voice files from disk; ship them with the standalone server.
  // kokoro-js reads its English voice from its own package folder.
  outputFileTracingIncludes: { "/api/tts": ["./tts-voices/**/*", "./tts-worker.mjs", "./node_modules/kokoro-js/voices/af_heart.bin"] },
  webpack(config, { isServer }) {
    config.resolve.alias = {
      ...config.resolve.alias,
      "@contracts": path.join(__dirname, "contracts"),
    };
    if (!isServer) {
      config.resolve.alias = { ...config.resolve.alias, sharp$: false, "onnxruntime-node$": false };
    }
    return config;
  },
  async redirects() {
    return [
      { source: "/about", destination: "/", permanent: false },
      { source: "/progress", destination: "/dashboard", permanent: false },
      { source: "/consent", destination: "/welcome", permanent: false },
      { source: "/login", destination: "/start", permanent: false },
      { source: "/register", destination: "/start", permanent: false },
      // Old demo links (`/?demo=1`) go straight into the app demo (the query is carried over).
      { source: "/", has: [{ type: "query", key: "demo", value: "(?!0$|false$).+" }], destination: "/home", permanent: false },
    ];
  },
  async headers() {
    return [
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
      { source: "/worklets/:file*", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};

export default withSerwist(nextConfig);
