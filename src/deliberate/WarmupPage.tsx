import { useEffect, useId, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useT } from '../i18n';
import { usePageMeta } from '../seo/PageMeta';

/**
 * Where "back" may go: a path inside this app and nothing else. A link built from the address bar must never send
 * someone to another site (`//host`, `/\host` and `scheme:` are all ways out).
 */
export function safeReturn(from: string | null): string | null {
  if (!from || !from.startsWith('/') || from.startsWith('//') || from.includes('\\')) return null;
  return from;
}

/**
 * The five-minute warm-up (docs/design/2026-12-15-person-centred.md): one moment of M's, looked at four ways,
 * about a minute each — what she said, how she said it, what you feel, what you would say — then one possible reply.
 * The minute is a suggestion shown as a slow line, never a lock. Nothing typed here is stored or sent.
 */
export function WarmupPage() {
  const s = useT();
  const w = s.deliberate.warmup;
  usePageMeta(`${w.heading} · ${s.appName}`, undefined);
  const [params] = useSearchParams();
  const back = safeReturn(params.get('from')) ?? '/practice';
  const [step, setStep] = useState(0);
  const [notes, setNotes] = useState<string[]>(() => w.steps.map(() => ''));
  const headingRef = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const total = w.steps.length;
  const done = step >= total;

  // Each new step takes focus, so a screen reader hears the step and not the old button.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    headingRef.current?.focus();
  }, [step]);

  const current = w.steps[step];
  return (
    <div className="warmup">
      <h1>{w.heading}</h1>
      <p className="lede">{w.lede}</p>
      <figure className="warmup-scene">
        <figcaption className="warmup-scene-h">{w.sceneLabel}</figcaption>
        {w.scene.map((line) => (
          <p key={line.text} className={line.kind === 'cue' ? 'warmup-cue' : 'warmup-speech'}>{line.text}</p>
        ))}
      </figure>

      {!done && current ? (
        <section className="warmup-step" aria-labelledby={`${id}-h`}>
          <p className="muted warmup-count">{w.stepOf(step + 1, total)}</p>
          <h2 id={`${id}-h`} ref={headingRef} tabIndex={-1}>{current.title}</h2>
          <p id={`${id}-p`}>{current.prompt}</p>
          {/* key: a fresh line each step, so the slow fill starts again */}
          <div key={step} className="warmup-minute" aria-hidden="true"><span /></div>
          <p className="muted warmup-minute-note">{w.minute}</p>
          <label className="visually-hidden" htmlFor={`${id}-t`}>{current.title}</label>
          <textarea
            id={`${id}-t`}
            aria-describedby={`${id}-p`}
            rows={3}
            maxLength={600}
            value={notes[step]}
            onChange={(e) => setNotes((n) => n.map((v, i) => (i === step ? e.target.value : v)))}
          />
          <div className="warmup-actions">
            <button type="button" className="btn primary" onClick={() => setStep((n) => n + 1)}>
              {step < total - 1 ? w.next : w.finish}
            </button>
            <Link to={back}>{w.skip}</Link>
          </div>
        </section>
      ) : (
        <section className="warmup-step" aria-labelledby={`${id}-h`}>
          <h2 id={`${id}-h`} ref={headingRef} tabIndex={-1}>{w.example.heading}</h2>
          {notes[total - 1]?.trim() && (
            <>
              <p className="warmup-yours-h">{w.example.yours}</p>
              <p className="warmup-yours">{notes[total - 1]}</p>
            </>
          )}
          <blockquote className="warmup-reply"><p>{w.example.reply}</p></blockquote>
          <p>{w.example.why}</p>
          <p>{w.example.compare}</p>
          <div className="warmup-actions">
            <Link className="btn primary" to={back}>{w.back}</Link>
            <button type="button" className="btn" onClick={() => { setNotes(w.steps.map(() => '')); setStep(0); }}>{w.again}</button>
          </div>
        </section>
      )}
      <p className="muted warmup-source">{w.source}</p>
    </div>
  );
}
