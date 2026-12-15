import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useAmbience } from '../ambience/AmbienceContext';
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

/** The row above a walkthrough or a question set: the focus button, and the line about the soundscape while one is playing. */
export function PracticeTools() {
  const { on, set, escapes } = useFocusMode();
  const { state } = useAmbience();
  const s = useT();
  const btn = useRef<HTMLButtonElement>(null);
  const seen = useRef(escapes);
  useEffect(() => {
    if (escapes !== seen.current) { seen.current = escapes; btn.current?.focus(); }
  }, [escapes]);
  return (
    <div className="practice-tools no-print">
      {state.playing && <p className="muted practice-tools-note">{s.ambience.note}</p>}
      {on && <span className="muted practice-tools-note">{s.focusMode.exitHint}</span>}
      <button ref={btn} type="button" className="btn focus-btn" aria-pressed={on} onClick={() => set(!on)}>{s.focusMode.label}</button>
    </div>
  );
}
