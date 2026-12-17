import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../i18n';
import { usePageMeta } from '../seo/PageMeta';

type Feel = 'chosen' | 'must';

/**
 * When practice is hard (Rousmaniere, chapter 12, with chapter 13's advice for trainees): notice the pull to avoid,
 * name it kindly, choose one small next step. Three short steps; each new step takes focus. Nothing ticked, chosen or
 * typed here is stored or sent, and nothing goes into the practice log: the point is the moment, not a record.
 */
export function InnerGamePage() {
  const s = useT();
  const g = s.deliberate.innerGame;
  usePageMeta(`${g.heading} · ${s.appName}`, undefined);
  const id = useId();
  const [step, setStep] = useState(0);
  const [ticked, setTicked] = useState<number[]>([]);
  const [word, setWord] = useState('');
  const [feel, setFeel] = useState<Feel | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const [own, setOwn] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Each new step takes focus, so a screen reader hears the step and not the old button.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    headingRef.current?.focus();
  }, [step]);

  const restart = () => { setTicked([]); setWord(''); setFeel(null); setPick(null); setOwn(''); setStep(0); };
  const chosen = own.trim() ? { label: own.trim(), to: '' } : pick !== null ? g.step.options[pick] : null;
  const total = 3;
  const head = (title: string) => <h2 id={`${id}-h`} ref={headingRef} tabIndex={-1}>{title}</h2>;

  return (
    <div className="inner-game">
      <h1>{g.heading}</h1>
      <p className="lede">{g.lede}</p>

      {step === 0 && (
        <section className="warmup-step" aria-labelledby={`${id}-h`}>
          <p className="muted warmup-count">{g.stepOf(1, total)}</p>
          {head(g.notice.title)}
          <fieldset className="ig-fieldset">
            <legend>{g.notice.prompt}</legend>
            {g.notice.options.map((o, i) => (
              <label key={o} className="check">
                <input type="checkbox" checked={ticked.includes(i)} onChange={(e) => setTicked((t) => (e.target.checked ? [...t, i] : t.filter((x) => x !== i)))} />
                <span>{o}</span>
              </label>
            ))}
          </fieldset>
          <label htmlFor={`${id}-w`}>{g.notice.wordLabel}</label>
          <input id={`${id}-w`} type="text" className="ig-text" maxLength={80} autoComplete="off" value={word} onChange={(e) => setWord(e.target.value)} />
          <div className="warmup-actions">
            <button type="button" className="btn primary" onClick={() => setStep(1)}>{g.next}</button>
          </div>
        </section>
      )}

      {step === 1 && (
        <section className="warmup-step" aria-labelledby={`${id}-h`}>
          <p className="muted warmup-count">{g.stepOf(2, total)}</p>
          {head(g.name.title)}
          <p>{g.name.frustration}</p>
          <p className="ig-kind">{g.name.kind}</p>
          <fieldset className="ig-fieldset">
            <legend>{g.name.legend}</legend>
            {(['chosen', 'must'] as const).map((k) => (
              <label key={k} className="check">
                <input type="radio" name={`${id}-feel`} checked={feel === k} onChange={() => setFeel(k)} />
                <span>{g.name.options[k].label}</span>
              </label>
            ))}
          </fieldset>
          <div aria-live="polite">{feel && <p className="ig-reply">{g.name.options[feel].reply}</p>}</div>
          <div className="warmup-actions">
            <button type="button" className="btn primary" onClick={() => setStep(2)}>{g.next}</button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="warmup-step" aria-labelledby={`${id}-h`}>
          <p className="muted warmup-count">{g.stepOf(3, total)}</p>
          {head(g.step.title)}
          <p className="muted">{g.step.kinds}</p>
          <fieldset className="ig-fieldset">
            <legend>{g.step.legend}</legend>
            {g.step.options.map((o, i) => (
              <label key={o.label} className="check">
                <input type="radio" name={`${id}-step`} checked={pick === i} onChange={() => setPick(i)} />
                <span>{o.label}</span>
              </label>
            ))}
          </fieldset>
          <label htmlFor={`${id}-o`}>{g.step.ownLabel}</label>
          <input id={`${id}-o`} type="text" className="ig-text" maxLength={160} autoComplete="off" value={own} onChange={(e) => setOwn(e.target.value)} />
          <div className="warmup-actions">
            <button type="button" className="btn primary" disabled={!chosen} onClick={() => setStep(3)}>{g.finish}</button>
          </div>
        </section>
      )}

      {step === 3 && chosen && (
        <section className="warmup-step" aria-labelledby={`${id}-h`}>
          {head(g.done.heading)}
          <p className="ig-chosen">{chosen.label}</p>
          <p>{g.done.sayIt}</p>
          <div className="warmup-actions">
            {chosen.to && <Link className="btn primary" to={chosen.to}>{g.done.go}</Link>}
            <button type="button" className="btn" onClick={restart}>{g.again}</button>
          </div>
        </section>
      )}

      <p className="ig-care">{g.care}</p>
      <p className="dp-evidence">{g.evidence}</p>
      <p className="muted warmup-source">{g.source}</p>
      <p><Link to="/practice">{g.back}</Link></p>
    </div>
  );
}
