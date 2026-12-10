import { registerSW } from 'virtual:pwa-register';
import { pwaStatus } from './pwaStatus';

/** Production builds only, and only where the browser has service workers. Never throws. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    const updateSW = registerSW({
      onNeedRefresh: () => pwaStatus.needRefresh(() => { void updateSW(true); }),
      onOfflineReady: () => pwaStatus.offlineReady(),
    });
  } catch {
    /* no offline support; the app works as before */
  }
}
