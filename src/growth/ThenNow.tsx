import { useState } from 'react';
import { useLocale, useT } from '../i18n';
import type { Attempt } from '../progress/types';
import { useGrowth } from './GrowthContext';
import { effectiveCount } from './points';
import { thenAndNow, type Pair } from './thenNow';
import { loadNotes, saveNote } from './storage';

const date = (iso: string, locale: string) => new Date(iso).toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' });

/** One pair, side by side: the client's words, then the student's first and latest answer. */
export function PairView({ pair, client, headingLevel = 3 }: { pair: Pair; client?: string; headingLevel?: 3 | 4 }) {
  const s = useT();
  const t = s.growth.thenNow;
  const { locale } = useLocale();
  const H = `h${headingLevel}` as 'h3' | 'h4';
  const side = (label: string, a: Attempt) => (
    <div>
      <H>{label}</H>
      <blockquote>{a.response}</blockquote>
      <p className="muted">{t.criteria(effectiveCount(a))}</p>
    </div>
  );
  return (
    <div className="growth-pair">
      {client && <p className="client-line"><span className="visually-hidden">{t.clientSays}: </span>“{client}”</p>}
      <div className="growth-pair-sides">
        {side(t.then(date(pair.first.createdAt, locale)), pair.first)}
        {side(t.now(date(pair.latest.createdAt, locale)), pair.latest)}
      </div>
    </div>
  );
}

/** Then and now on a module's reflection page (plan 3.8), with two short notes kept in this browser. */
export function ThenNowSection({ slug, attempts, clientOf }: { slug: string; attempts: Attempt[]; clientOf: (itemId: string) => string | undefined }) {
  const s = useT();
  const t = s.growth.thenNow;
  const { enabled, storage } = useGrowth();
  const [note, setNote] = useState(() => (enabled ? loadNotes(storage)[slug] : undefined) ?? { then: '', next: '' });
  const [saved, setSaved] = useState(false);
  if (!enabled) return null;
  const pairs = thenAndNow(attempts, { slug, limit: 2 });
  return (
    <section className="card growth-thennow" aria-labelledby="growth-thennow-h">
      <h2 id="growth-thennow-h">{t.heading}</h2>
      {pairs.length === 0 ? <p className="muted">{t.none}</p> : (
        <>
          <p className="muted">{t.lede}</p>
          {pairs.map((p) => <PairView key={p.itemId} pair={p} client={clientOf(p.itemId)} />)}
        </>
      )}
      <div className="field">
        <label htmlFor="growth-then">{t.promptThen}</label>
        <textarea id="growth-then" rows={3} value={note.then} onChange={(e) => { setNote({ ...note, then: e.target.value }); setSaved(false); }} />
      </div>
      <div className="field">
        <label htmlFor="growth-next">{t.promptNext}</label>
        <textarea id="growth-next" rows={3} value={note.next} onChange={(e) => { setNote({ ...note, next: e.target.value }); setSaved(false); }} />
      </div>
      <p className="muted">{t.privacy}</p>
      <button type="button" className="btn" onClick={() => { saveNote(storage, slug, note); setSaved(true); }}>{t.save}</button>
      <p role="status" className="growth-status">{saved ? t.saved : ''}</p>
    </section>
  );
}
