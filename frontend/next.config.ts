import path from "node:path";
import type { NextConfig } from "next";
import withSerwistInit from "@serwist/next";

/**
 * Optional same-origin proxy (one-container deploys such as the Hugging Face Space):
 * BACKEND_URL=http://127.0.0.1:8000 + NEXT_PUBLIC_API_URL=/ → `/api/*` (HTTP and the live-reading
 * WebSocket) is forwarded to FastAPI by `next start`. On Vercel leave both unset (Browser mode) or
 * point NEXT_PUBLIC_API_URL straight at a hosted backend; the browser then talks to it directly.
 */
const BACKEND_URL = process.env.BACKEND_URL?.replace(/\/+$/, "");

const withSerwist = withSerwistInit({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  // No service worker in dev: it would cache stale bundles while you edit.
  // E2E builds skip it: two builds side by side would overwrite each other's public/sw.js.
  disable: process.env.NODE_ENV !== "production" || !!process.env.NEXT_DIST_DIR,
  register: true,
  reloadOnOnline: false,
});

const nextConfig: NextConfig = {
  // E2E builds go to their own folders (NEXT_PUBLIC_* values are inlined at build time).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Docker sets NEXT_OUTPUT=standalone (node server.js); Vercel and `next start` use the normal output.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  reactStrictMode: true,
  poweredByHeader: false,
  // The app imports ../contracts (shared with the FastAPI backend).
  outputFileTracingRoot: path.join(__dirname, ".."),
  experimental: { externalDir: true },
  // Transformers.js: Node-only backends must never reach the browser bundle.
  serverExternalPackages: ["sharp", "onnxruntime-node"],
  webpack(config, { isServer }) {
    config.resolve.alias = {
      ...config.resolve.alias,
      "@contracts": path.join(__dirname, "../contracts"),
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
      // Old demo links (`/?demo=1`) go straight into the app demo (the query is carried over).
      { source: "/", has: [{ type: "query", key: "demo", value: "(?!0$|false$).+" }], destination: "/home", permanent: false },
    ];
  },
  async rewrites() {
    return BACKEND_URL ? [{ source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` }] : [];
  },
  async headers() {
    return [
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
      { source: "/worklets/:file*", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};

export default withSerwist(nextConfig);
