import { useSyncExternalStore } from 'react';
import { useT } from '../i18n';
import { pwaStatus } from './pwaStatus';

/** "A new version is ready" (never reloads by itself) and, once, "ready to use offline". */
export function PwaBanner() {
  const t = useT().guest;
  const s = useSyncExternalStore(pwaStatus.subscribe, pwaStatus.get, pwaStatus.get);
  if (s.kind === 'none') return null;
  return (
    <div role="status" className="notice">
      {s.kind === 'update' ? (
        <>
          <span>{t.updateText}</span>{' '}
          <button type="button" className="btn primary" onClick={s.apply}>{t.updateReload}</button>{' '}
          <button type="button" className="btn" onClick={pwaStatus.dismiss}>{t.updateLater}</button>
        </>
      ) : (
        <>
          <span>{t.offlineReady}</span>{' '}
          <button type="button" className="btn" onClick={pwaStatus.dismiss}>{t.dismiss}</button>
        </>
      )}
    </div>
  );
}
