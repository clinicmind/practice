import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { AmbienceControl, useAmbience } from '../ambience/AmbienceContext';
import { FocusToggle, isFocusPath, useFocusMode } from '../immersive/FocusMode';
import { useReportsEnabled } from '../reports/ReportsContext';
import { PwaBanner } from '../pwa/PwaBanner';
import { pwaStatus } from '../pwa/pwaStatus';
import { LOCALE_NAME, useLocale, useT } from '../i18n';

export function Layout({ children, wasReset }: { children: ReactNode; wasReset?: boolean }) {
  const s = useT();
  const { locale, setLocale, available } = useLocale();
  const [showReset, setShowReset] = useState(!!wasReset);
  const { status, profile, signOut } = useAuth();
  const reportsOn = useReportsEnabled() && status !== 'guest';
  const { on: focus } = useFocusMode();
  const { state: sound } = useAmbience();
  const { pathname } = useLocation();
  const pwa = useSyncExternalStore(pwaStatus.subscribe, pwaStatus.get, pwaStatus.get);
  // One new notice at a time: the sound hint waits while the offline, update, reset or self-study notice is showing.
  const otherNotice = pwa.kind !== 'none' || showReset || status === 'guest';
  return (
    <div className={focus ? 'shell focus-mode' : 'shell'}>
      <a className="skip" href="#main">{s.common.skipToContent}</a>
      <header className={focus && !sound.visible ? 'site-header no-ambience' : 'site-header'}>
        <Link to="/" className="brand">{s.appName}</Link>
        <span className="lang-switches" role="group" aria-label={s.common.language}>
          {/* Every language is listed, so the reader can always see where they are. The current one is marked and does nothing:
              aria-disabled (not disabled) keeps keyboard focus on it after a switch. */}
          {available.map((l) => {
            const current = l === locale;
            return (
              <button
                key={l} type="button" lang={l}
                className={current ? 'btn lang-switch current' : 'btn lang-switch'}
                aria-current={current ? 'true' : undefined}
                aria-disabled={current ? 'true' : undefined}
                onClick={() => { if (!current) setLocale(l); }}
              >
                {LOCALE_NAME[l]}
              </button>
            );
          })}
        </span>
        <AmbienceControl hintBlocked={otherNotice} />
        {isFocusPath(pathname) && <FocusToggle />}
        {reportsOn && <Link to="/reports" className="reports-link">{s.reports.nav}</Link>}
        {status === 'guest' && <Link to="/login" className="reports-link">{s.guest.classLogin}</Link>}
        {profile && (status === 'student' || status === 'supervisor') && (
          <nav className="account" aria-label={s.common.account}>
            {status === 'supervisor' && <Link to="/supervisor">{s.auth.supervisorLink}</Link>}
            <span className="muted">{s.auth.signedInAs(profile.displayName)}</span>
            <button type="button" className="btn" onClick={() => void signOut()}>{s.auth.signOut}</button>
          </nav>
        )}
      </header>
      <PwaBanner />
      {showReset && (
        <div role="status" className="notice">
          <span>{s.notice.storeReset}</span>{' '}
          <button type="button" className="btn" onClick={() => setShowReset(false)}>{s.notice.dismiss}</button>
        </div>
      )}
      {/* In an <aside> so the note sits in a landmark like the rest of the page (axe "region"); it looks the same. */}
      {status === 'guest' && <aside><p role="note" className="notice">{s.guest.notice}</p></aside>}
      <main id="main" tabIndex={-1}>{children}</main>
      <footer className="site-footer">
        <p>{s.footer}</p>
      </footer>
    </div>
  );
}
