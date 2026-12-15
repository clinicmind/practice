import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useT } from '../i18n';

/**
 * Focus mode: the page header, footer and notices step aside, the page sits in a narrow reading column, the background warms.
 * It lasts while the learner moves between the walkthrough and the questions, and ends when they leave those pages
 * or reload. It is not saved: a mode that hides the way out should never be waiting for someone on their next visit.
 */
export const isFocusPath = (pathname: string) => /\/m\/[^/]+\/(walkthrough|drills)\//.test(pathname);

interface FocusValue { on: boolean; set(on: boolean): void; /** Goes up each time Esc ends the mode, so the button can take focus back. */ escapes: number }
const FocusContext = createContext<FocusValue>({ on: false, set() {}, escapes: 0 });
export const useFocusMode = () => useContext(FocusContext);

export function FocusModeProvider({ children }: { children: ReactNode }) {
  const [on, setOn] = useState(false);
  const [escapes, setEscapes] = useState(0);
  const { pathname } = useLocation();
  const focusable = isFocusPath(pathname);

  useEffect(() => { if (!focusable) setOn(false); }, [focusable]);
  useEffect(() => {
    document.documentElement.dataset.focus = on ? 'on' : 'off';
    return () => { delete document.documentElement.dataset.focus; };
  }, [on]);
  useEffect(() => {
    if (!on) return;
    // Esc closes an open menu first (that handler marks the event handled), and only then leaves focus mode.
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { setOn(false); setEscapes((n) => n + 1); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [on]);

  const value = useMemo(() => ({ on: on && focusable, set: setOn, escapes }), [on, focusable, escapes]);
  return <FocusContext.Provider value={value}>{children}</FocusContext.Provider>;
}

/**
 * The focus button, in the page header beside the sound control (so a phone's first screen is not spent on a toolbar).
 * Its name changes with the state ("Focus" / "Exit focus"). The Esc hint is for devices with a mouse or trackpad only (CSS).
 */
export function FocusToggle() {
  const { on, set, escapes } = useFocusMode();
  const s = useT();
  const btn = useRef<HTMLButtonElement>(null);
  const seen = useRef(escapes);
  useEffect(() => {
    if (escapes !== seen.current) { seen.current = escapes; btn.current?.focus(); }
  }, [escapes]);
  return (
    <span className="focus-toggle no-print">
      <button ref={btn} type="button" className="btn focus-btn" aria-pressed={on} title={on ? s.focusMode.exitHint : undefined} onClick={() => set(!on)}>
        {on ? s.focusMode.exit : s.focusMode.label}
      </button>
      {on && <span className="esc-hint" aria-hidden="true">{s.focusMode.exitHint}</span>}
    </span>
  );
}
