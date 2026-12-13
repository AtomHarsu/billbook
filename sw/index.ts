/// <reference no-default-lib="true" />
/// <reference lib="esnext" />
/// <reference lib="webworker" />
/**
 * BillBook's service worker (built by Serwist, open source).
 *
 * It does three things and nothing else:
 *   1. keeps the app's own files (scripts, styles, icons) so BillBook opens fast
 *      and the installed app starts even with a weak connection;
 *   2. shows a friendly "You're offline" page when a page can't be reached;
 *   3. nothing else. Business data is never cached here: every request to
 *      Supabase, and every page, goes to the network, so numbers are never stale
 *      and nothing private is stored for the next person on a shared device.
 */
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { CacheFirst, ExpirationPlugin, NetworkOnly, Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}
declare const self: ServiceWorkerGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    // Own images and fonts: safe to keep, they never hold business data.
    {
      matcher: ({ request, sameOrigin }) => sameOrigin && (request.destination === "image" || request.destination === "font"),
      handler: new CacheFirst({
        cacheName: "billbook-static-media",
        plugins: [new ExpirationPlugin({ maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 30 })],
      }),
    },
    // Page loads always go to the network; if that fails, the offline page below is shown.
    {
      matcher: ({ request, sameOrigin }) => sameOrigin && request.mode === "navigate",
      handler: new NetworkOnly(),
    },
  ],
  fallbacks: {
    entries: [
      {
        url: "/offline",
        matcher: ({ request }) => request.destination === "document",
      },
    ],
  },
});

serwist.addEventListeners();
