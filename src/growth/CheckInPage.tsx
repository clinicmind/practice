import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { loadModels } from '../content/client';
import type { Model } from '../content/schema';
import type { OpenItem } from '../extras/useCourse';
import { useT } from '../i18n';
import type { Attempt } from '../progress/types';
import { ErrorBlock } from '../routes/ModuleGate';
import { useGrowth } from './GrowthContext';
import { dueFor } from './HomeCard';
import { addCheckIn } from './storage';
import { useGrowthData } from './useGrowthData';

function latest(attempts: Attempt[], id: string): Attempt | undefined {
  let best: Attempt | undefined;
  for (const a of attempts) if (a.itemId === id && (!best || a.createdAt >= best.createdAt)) best = a;
  return best;
}

function CheckInStep({ item, earlier, index, total, last, onDone }: {
  item: OpenItem; earlier: Attempt | undefined; index: number; total: number; last: boolean; onDone: (met: number | null) => void;
}) {
  const s = useT();
  const r = s.growth.review;
  const x = s.practiceExtras.review;
  const [text, setText] = useState('');
  const [compared, setCompared] = useState(false);
  const [ticks, setTicks] = useState([false, false, false]);
  const [model, setModel] = useState<Model | null>(null);
  const headRef = useRef<HTMLHeadingElement>(null);
  const t = item.drill;
  useEffect(() => { if (compared) headRef.current?.focus(); }, [compared]);
  function compare() {
    setCompared(true);
    loadModels(item.slug, item.contentLocale, item.stage).then((all) => setModel(all[t.id] ?? null), () => setModel(null));
  }
  return (
    <article className="card drill growth-checkin" aria-label={r.itemOf(index + 1, total)}>
      <p className="muted">{r.itemOf(index + 1, total)}</p>
      <p className="muted"><strong>{r.situation}:</strong> {t.context}</p>
      <p className="client-line"><span className="visually-hidden">{r.clientSays}: </span>“{t.client}”</p>
      {!compared ? (
        <>
          <div className="field">
            <label htmlFor="checkin-answer">{r.yourAnswer}</label>
            <textarea id="checkin-answer" rows={4} value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          <div className="row">
            <button type="button" className="btn primary" disabled={text.trim().length === 0} onClick={compare}>{r.compare}</button>
            <button type="button" className="btn" onClick={() => onDone(null)}>{r.skip}</button>
          </div>
        </>
      ) : (
        <>
          <div className="compare">
            <div className="mine">
              <h2 className="h-sub" ref={headRef} tabIndex={-1}>{r.earlier}</h2>
              <blockquote>{earlier?.response}</blockquote>
              <h2 className="h-sub">{r.now}</h2>
              <blockquote>{text}</blockquote>
            </div>
            {model && (
              <section className="model" aria-labelledby="checkin-model">
                <h2 className="h-sub" id="checkin-model">{x.exampleHeading}</h2>
                <blockquote>{model.model_response}</blockquote>
                <p>{model.why}</p>
              </section>
            )}
          </div>
          <fieldset>
            <legend>{r.criteriaLegend}</legend>
            {t.criteria.map((c, i) => (
              <label key={i} className="check">
                <input type="checkbox" checked={ticks[i]} onChange={(e) => setTicks(ticks.map((v, j) => (j === i ? e.target.checked : v)))} />
                <span>{c}</span>
              </label>
            ))}
          </fieldset>
          <div className="row">
            <button type="button" className="btn primary" onClick={() => onDone(ticks.filter(Boolean).length)}>{last ? r.finish : r.save}</button>
          </div>
        </>
      )}
    </article>
  );
}

/**
 * /practice/review: "clients who would like to check in" (plan 3.5). At most five, never an overdue count.
 * The answer is compared, the student ticks the criteria, and only the date and the number ticked are kept, in this
 * browser. No attempt is saved, so a check-in can never change a pass.
 */
export function CheckInPage() {
  const s = useT();
  const r = s.growth.review;
  const { storage } = useGrowth();
  const state = useGrowthData();
  const [step, setStep] = useState(0);
  const [saved, setSaved] = useState(0);
  const doneRef = useRef<HTMLHeadingElement>(null);
  // Picked once when the data arrives, so saving one check-in does not reshuffle the rest.
  const picked = useMemo(() => {
    if (state.status !== 'ready') return null;
    const ids = dueFor(state.data);
    return ids.flatMap((id) => { const it = state.data.items.find((i) => i.drill.id === id); return it ? [it] : []; });
  }, [state.status]);
  const finished = picked !== null && picked.length > 0 && step >= picked.length;
  useEffect(() => { if (finished) doneRef.current?.focus(); }, [finished]);

  if (state.status === 'loading') return <p>{s.common.loading}</p>;
  if (state.status === 'error') return <ErrorBlock message={r.loadError} onRetry={state.reload} />;
  const items = picked ?? [];
  const links = <p><Link to="/practice/growth">{r.growthLink}</Link> · <Link to="/">{r.backHome}</Link></p>;
  if (items.length === 0) {
    return (
      <div>
        <h1>{r.heading}</h1>
        <p>{r.none}</p>
        <p className="muted">{r.localNote}</p>
        {links}
      </div>
    );
  }
  if (finished) {
    return (
      <div>
        <h1 ref={doneRef} tabIndex={-1}>{r.doneHeading}</h1>
        <p role="status">{r.done(saved)}</p>
        <p className="muted">{r.spacing}</p>
        <p className="muted">{r.localNote}</p>
        {links}
      </div>
    );
  }
  const item = items[step];
  return (
    <div>
      <h1>{r.heading}</h1>
      <p className="lede">{r.lede}</p>
      <CheckInStep
        key={item.drill.id} item={item} earlier={latest(state.data.attempts, item.drill.id)}
        index={step} total={items.length} last={step === items.length - 1}
        onDone={(met) => {
          if (met !== null) { addCheckIn(storage, { itemId: item.drill.id, at: new Date().toISOString(), met }); setSaved((n) => n + 1); }
          setStep((n) => n + 1);
        }}
      />
      <p className="muted">{r.localNote}</p>
    </div>
  );
}
