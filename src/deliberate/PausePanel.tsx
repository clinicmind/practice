import { useEffect, useId, useRef, useState } from 'react';
import { useT } from '../i18n';

/**
 * Hard items only: an optional ten seconds to notice body, thoughts and the wish to avoid, before answering
 * (Rousmaniere ch. 8; ch. 10 exercises 1 and 4). The one word is for the student; it is never stored.
 */
export function PausePanel({ onDone }: { onDone: () => void }) {
  const s = useT().deliberate.pause;
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState('');
  const id = useId();
  const headRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (open) headRef.current?.focus(); }, [open]);
  if (!open) return <p className="pause-open"><button type="button" className="btn" onClick={() => setOpen(true)}>{s.open}</button></p>;
  return (
    <section className="pause-panel" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} ref={headRef} tabIndex={-1}>{s.heading}</h2>
      <span className="pause-line" aria-hidden="true"><span /></span>
      <ul>{s.prompts.map((p) => <li key={p}>{p}</li>)}</ul>
      <label htmlFor={`${id}-w`}>{s.wordLabel}</label>
      <input id={`${id}-w`} type="text" maxLength={40} autoComplete="off" value={word} onChange={(e) => setWord(e.target.value)} />
      <p><button type="button" className="btn" onClick={() => { setOpen(false); setWord(''); onDone(); }}>{s.done}</button></p>
    </section>
  );
}
