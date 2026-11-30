import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "पढ़ो बोलो — Padho Bolo",
    short_name: "पढ़ो बोलो",
    description: "Voice-first Hindi reading coach for parents",
    lang: "hi",
    start_url: "/start",
    scope: "/",
    display: "standalone",
    theme_color: "#F59E0B",
    background_color: "#FBF6EF",
    icons: [
      { src: "/favicon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
