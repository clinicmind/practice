import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useReportsEnabled } from '../reports/ReportsContext';
import { PwaBanner } from '../pwa/PwaBanner';
import { LOCALE_NAME, useLocale, useT, type Locale } from '../i18n';

export function Layout({ children, wasReset }: { children: ReactNode; wasReset?: boolean }) {
  const s = useT();
  const { locale, setLocale, available } = useLocale();
  // Two languages: one button to the other language (as before). Three: one button per other language.
  const others: Locale[] = available.filter((l) => l !== locale);
  const [showReset, setShowReset] = useState(!!wasReset);
  const { status, profile, signOut } = useAuth();
  const reportsOn = useReportsEnabled() && status !== 'guest';
  return (
    <div className="shell">
      <a className="skip" href="#main">{s.common.skipToContent}</a>
      <header className="site-header">
        <Link to="/" className="brand">{s.appName}</Link>
        <span className="lang-switches" role="group" aria-label={s.common.language}>
          {/* Keyed by position: with two languages the one button is reused, so keyboard focus stays on it after a switch. */}
          {others.map((l, i) => (
            <button key={i} type="button" className="btn lang-switch" lang={l} onClick={() => setLocale(l)}>
              {LOCALE_NAME[l]}
            </button>
          ))}
        </span>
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
      {status === 'guest' && <p role="note" className="notice">{s.guest.notice}</p>}
      <main id="main" tabIndex={-1}>{children}</main>
      <footer className="site-footer">
        <p>{s.footer}</p>
      </footer>
    </div>
  );
}
