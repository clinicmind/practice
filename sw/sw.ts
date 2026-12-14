/// <reference lib="webworker" />
// The service worker (built by vite-plugin-pwa, strategy injectManifest).
//
//  1. App shell: index.html, the JavaScript and CSS the build made, the icons. Precached on install, so the app
//     opens with no network. Any page address opens index.html (the app is a single-page app).
//  2. Course content (/content/**.json): network first, so a fixed or withdrawn module reaches people at once;
//     when the network is slow (4 s) or gone, the copy from the last time it was opened is used.
//  3. Fonts and the Chinese font stylesheets: kept the first time they are used.
//  4. Illustrations (/img/*.webp): not precached; kept the first time they are shown, refreshed in the background.
//  Not cached: Supabase and anything else on another origin.
//
// A new version waits until the student presses "Reload to update" (the page sends SKIP_WAITING).
import { clientsClaim } from 'workbox-core';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies';
import { isCacheableImage, isCacheableJson, isContentRequest, isIllustration, isLazyAsset } from './rules';

declare const self: ServiceWorkerGlobalScope;

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html')));

registerRoute(
  ({ url }) => isContentRequest(url, self.location.origin),
  new NetworkFirst({
    cacheName: 'cm-content-v1',
    networkTimeoutSeconds: 4,
    plugins: [
      { cacheWillUpdate: async ({ response }) => (isCacheableJson(response) ? response : null) },
      new ExpirationPlugin({ maxEntries: 400 }),
    ],
  }),
);

registerRoute(
  ({ url }) => isLazyAsset(url, self.location.origin),
  new CacheFirst({
    cacheName: 'cm-assets-v1',
    plugins: [new CacheableResponsePlugin({ statuses: [200] }), new ExpirationPlugin({ maxEntries: 600 })],
  }),
);

registerRoute(
  ({ url }) => isIllustration(url, self.location.origin),
  new StaleWhileRevalidate({
    cacheName: 'cm-img-v1',
    plugins: [
      { cacheWillUpdate: async ({ response }) => (isCacheableImage(response) ? response : null) },
      new ExpirationPlugin({ maxEntries: 120 }),
    ],
  }),
);

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') void self.skipWaiting();
});
clientsClaim();
