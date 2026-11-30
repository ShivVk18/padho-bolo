/// <reference lib="webworker" />
// Service worker (Serwist): precaches the app shell, fonts, images and story data from the build.
// Never caches the FastAPI backend (/api), and never touches the Hugging Face model files that
// Transformers.js keeps in its own Cache Storage bucket.
import { defaultCache } from "@serwist/next/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { NetworkOnly, Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const isApi = ({ url, sameOrigin }: { url: URL; sameOrigin: boolean }) => sameOrigin && url.pathname.startsWith("/api/");
const isModelHost = ({ url }: { url: URL }) => /(^|\.)huggingface\.co$|(^|\.)hf\.co$|cdn\.jsdelivr\.net$/.test(url.hostname);

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    { matcher: isApi, handler: new NetworkOnly() },
    { matcher: isModelHost, handler: new NetworkOnly() },
    ...defaultCache,
  ],
  fallbacks: undefined,
});

serwist.addEventListeners();
