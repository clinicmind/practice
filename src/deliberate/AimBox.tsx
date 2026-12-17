import { useId, useState } from 'react';
import { useT } from '../i18n';

/**
 * Before a round: one small, specific aim. Optional. Once set, it stays on screen for the round,
 * so the student practises toward it rather than through the items.
 */
export function AimBox({ aim, onSet, open }: { aim: string | null; onSet: (aim: string) => void; open: boolean }) {
  const s = useT().deliberate.aim;
  const [text, setText] = useState('');
  const id = useId();
  // On a phone the box starts folded to one line, so the client's words stay on the first screen.
  const [unfolded] = useState(() => !(typeof window !== 'undefined' && window.matchMedia?.('(max-width: 600px)').matches));
  if (aim) return <p className="aim-set"><span className="aim-set-h">{s.yours}</span>{aim}</p>;
  if (aim !== null || !open) return null;
  return (
    <details className="aim-box" open={unfolded}>
      <summary className="aim-h">{s.label}</summary>
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) onSet(text.trim()); }}>
        <label htmlFor={id} className="visually-hidden">{s.label}</label>
        <p className="muted" id={`${id}-hint`}>{s.hint}</p>
        <div className="aim-row">
          <input id={id} aria-describedby={`${id}-hint`} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} />
          <button type="submit" className="btn" disabled={!text.trim()}>{s.set}</button>
        </div>
      </form>
    </details>
  );
}
