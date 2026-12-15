import { useEffect, useId, useRef, useState } from 'react';
import type { ModuleBundle } from '../content/schema';
import { useT } from '../i18n';
import { Illustration } from '../illustrations/Illustration';
import {
  candidatePairs, drawQuestions, loadCompareResults, saveCompareResult, type CompareQuestion, type CompareResult,
} from './compareCheck';

type Phase = { name: 'idle' } | { name: 'asking'; qs: CompareQuestion[]; i: number; correct: number; picked: string | null } | { name: 'done'; correct: number; total: number };

/**
 * An optional card at the end of a module: pick the closer of two responses at five decision points of the walkthrough,
 * then read the reviewed reason for each. The result is kept in this browser only and is not read by the pass rules.
 */
export function CompareCheck({ stage, slug, bundle }: { stage: string; slug: string; bundle: ModuleBundle }) {
  const s = useT();
  const t = s.compareCheck;
  const uid = useId();
  const moduleKey = `${stage}/${slug}`;
  const [phase, setPhase] = useState<Phase>({ name: 'idle' });
  const [last, setLast] = useState<CompareResult | undefined>(() => loadCompareResults()[moduleKey]);
  const [choice, setChoice] = useState<string | null>(null);
  const headRef = useRef<HTMLHeadingElement>(null);
  const focusNext = useRef(false);
  useEffect(() => { if (focusNext.current) { focusNext.current = false; headRef.current?.focus(); } });

  if (candidatePairs(bundle).length === 0) return null;

  function start() {
    const qs = drawQuestions(bundle);
    if (qs.length === 0) return;
    focusNext.current = true;
    setChoice(null);
    setPhase({ name: 'asking', qs, i: 0, correct: 0, picked: null });
  }

  const card = (children: React.ReactNode) => (
    <section className="card compare-check" aria-labelledby={`${uid}-h`}>{children}</section>
  );

  if (phase.name === 'idle') {
    return card(
      <>
        <h2 id={`${uid}-h`} ref={headRef} tabIndex={-1} style={{ marginTop: 0 }}>{t.heading}</h2>
        <div className="aside-art compare-intro">
          <p>{t.intro}</p>
          <Illustration name="compare-check" sizes="6rem" />
        </div>
        {last && <p className="muted" role="status">{t.lastResult(last.correct, last.total)}</p>}
        <button type="button" className="btn primary" onClick={start}>{t.start}</button>
      </>,
    );
  }

  if (phase.name === 'done') {
    return card(
      <>
        <h2 id={`${uid}-h`} ref={headRef} tabIndex={-1} style={{ marginTop: 0 }}>{t.resultHeading}</h2>
        <p className="compare-score" role="status"><strong>{t.score(phase.correct, phase.total)}</strong></p>
        <p className="muted">{t.resultNote}</p>
        <p>
          <button type="button" className="btn primary" onClick={start}>{t.redo}</button>{' '}
          <button type="button" className="btn" onClick={() => { focusNext.current = true; setPhase({ name: 'idle' }); }}>{t.backToModule}</button>
        </p>
      </>,
    );
  }

  const { qs, i, correct, picked } = phase;
  const q = qs[i];
  const answered = picked !== null;
  const lastQ = i === qs.length - 1;

  function confirm() {
    if (!choice) return;
    const ok = q.options.find((o) => o.id === choice)?.fit === 'strong';
    setPhase({ ...phase as Extract<Phase, { name: 'asking' }>, picked: choice, correct: correct + (ok ? 1 : 0) });
  }
  function next() {
    if (lastQ) {
      const result = { correct, total: qs.length, at: new Date().toISOString() };
      saveCompareResult(moduleKey, result);
      setLast(result);
      focusNext.current = true;
      setPhase({ name: 'done', correct, total: qs.length });
    } else {
      focusNext.current = true;
      setChoice(null);
      setPhase({ name: 'asking', qs, i: i + 1, correct, picked: null });
    }
  }

  return card(
    <>
      <h2 id={`${uid}-h`} ref={headRef} tabIndex={-1} style={{ marginTop: 0 }}>{t.questionOf(i + 1, qs.length)}</h2>
      <p className="muted"><strong>{t.situation}:</strong> {q.prompt}</p>
      {q.clientLine && <p className="client-line"><span className="visually-hidden">{t.clientSays}: </span>“{q.clientLine}”</p>}
      <fieldset disabled={answered}>
        <legend className="prompt">{t.choose}</legend>
        {q.options.map((o, k) => (
          <label key={o.id} className="check">
            <input type="radio" name={`${uid}-q${i}`} checked={choice === o.id} onChange={() => setChoice(o.id)} />{' '}
            <span><span className="muted">{t.optionLabel(k + 1)}: </span>{o.text}</span>
          </label>
        ))}
      </fieldset>
      {!answered ? (
        <button type="button" className="btn primary" disabled={!choice} onClick={confirm}>{t.confirm}</button>
      ) : (
        <div role="status">
          <p><strong>{q.options.find((o) => o.id === picked)?.fit === 'strong' ? t.right : t.wrong}</strong></p>
          {q.options.map((o, k) => (
            <div key={o.id} className="compare-reason">
              <p>
                <strong>{t.optionLabel(k + 1)}</strong> <span className={`fit fit-${o.fit}`}>{s.walkthrough.fit[o.fit]}</span>
                {o.id === picked && <span className="muted"> · {t.yourPick}</span>}
              </p>
              <p>{o.note}</p>
            </div>
          ))}
          <button type="button" className="btn primary" onClick={next}>{lastQ ? t.finish : t.next}</button>
        </div>
      )}
    </>,
  );
}
