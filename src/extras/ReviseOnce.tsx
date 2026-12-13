import { useId, useState } from 'react';
import { useT } from '../i18n';

/**
 * "Revise once more": after the example is shown, an optional second try at the same moment.
 * It lives in this component's memory only. It never reaches the progress store, so the saved attempt
 * (and with it the pass count) is exactly what it was before.
 */
export function ReviseOnce({ criteria, firstVersion }: { criteria: readonly string[]; firstVersion: string }) {
  const x = useT().practiceExtras.revise;
  const uid = useId();
  const [text, setText] = useState('');
  // A criterion's index, or 'other' when none of the three is what the learner wants to improve.
  const [focus, setFocus] = useState<number | 'other' | null>(null);
  const [shown, setShown] = useState(false);
  const ready = text.trim().length > 0 && focus !== null;

  if (shown && focus !== null) {
    return (
      <section className="revise" aria-labelledby={`${uid}-h`}>
        <h3 id={`${uid}-h`}>{x.heading}</h3>
        <p className="muted">{focus === 'other' ? x.focusLabelOther : x.focusLabel(criteria[focus])}</p>
        <div className="revise-pair" role="group" aria-label={x.compareLabel}>
          <div>
            <h4>{x.first}</h4>
            <blockquote>{firstVersion}</blockquote>
          </div>
          <div>
            <h4>{x.second}</h4>
            <blockquote>{text}</blockquote>
          </div>
        </div>
        <p className="practice-note">{x.practiceNote}</p>
        <p className="muted">{x.leaveNote}</p>
        <button type="button" className="btn" onClick={() => setShown(false)}>{x.edit}</button>
      </section>
    );
  }
  return (
    <section className="revise" aria-labelledby={`${uid}-h`}>
      <h3 id={`${uid}-h`}>{x.heading}</h3>
      <p className="muted">{x.intro}</p>
      <fieldset>
        <legend>{x.focusLegend}</legend>
        {criteria.map((c, i) => (
          <label key={i} className="check">
            <input type="radio" name={`${uid}-focus`} checked={focus === i} onChange={() => setFocus(i)} /> {c}
          </label>
        ))}
        <label className="check">
          <input type="radio" name={`${uid}-focus`} checked={focus === 'other'} onChange={() => setFocus('other')} /> {x.focusOther}
        </label>
      </fieldset>
      <div className="field">
        <label htmlFor={`${uid}-text`}>{x.textLabel}</label>
        {/* Said right next to the box, because this is the one place where typing looks like an answer that counts. */}
        <p id={`${uid}-note`} className="practice-note">{x.practiceNote}</p>
        <textarea id={`${uid}-text`} aria-describedby={`${uid}-note`} rows={4} value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      <button type="button" className="btn primary" disabled={!ready} onClick={() => setShown(true)}>{x.show}</button>
    </section>
  );
}
