/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { fileURLToPath, URL } from "node:url";

// VITE_BASE lets the GitHub Pages workflow build under /<repo>/.
const base = process.env.VITE_BASE ?? "/";

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg"],
      manifest: {
        name: "पढ़ो बोलो — Padho Bolo",
        short_name: "पढ़ो बोलो",
        description: "Voice-first Hindi reading coach for parents",
        lang: "hi",
        theme_color: "#F59E0B",
        background_color: "#FBF6EF",
        display: "standalone",
        start_url: ".",
        icons: [{ src: "favicon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
      },
      workbox: {
        // A new build takes over at once (no stale bundle talking to a newer server); old caches are dropped.
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        navigateFallbackDenylist: [/^\/api/], globPatterns: ["**/*.{js,css,html,svg,woff2}", "images/owl-*.png"] },
    }),
  ],
  resolve: {
    alias: {
      "@contracts": fileURLToPath(new URL("../contracts", import.meta.url)),
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    host: true,
    fs: { allow: [".."] },
    // ws: true also proxies the live-reading WebSocket at /api/ws/*.
    proxy: { "/api": { target: process.env.VITE_PROXY_TARGET ?? "http://localhost:8000", changeOrigin: true, ws: true } },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    exclude: ["e2e/**", "node_modules/**", "dist/**"],
    css: false,
  },
});
