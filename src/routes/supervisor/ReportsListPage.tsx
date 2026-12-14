import { useCallback, useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { DriveStatusPanel } from '../../components/DriveStatusPanel';
import { useT } from '../../i18n';
import { KINDS, dueDay, type Kind } from '../../reports/periods';
import { useReportsApi, type CohortSchedule, type PurgeResult, type ReviewRow } from '../../reports/ReportsContext';

/** From this many leftover flags a report is marked, so the supervisor reads it with care. */
const HEAVY = 3;
const total = (r: ReviewRow) => Object.values(r.summary).reduce((n, v) => n + v.found, 0);

type Purge = { phase: 'idle' | 'asking' | 'working' } | { phase: 'done'; result: PurgeResult };

function PurgePanel({ onDone, store }: { onDone: () => void; store: 'drive' | 'supabase' }) {
  const all = useT();
  const t = all.reportsReview.purge;
  const st = all.submissions.storage;
  const onSupabase = store === 'supabase';
  const api = useReportsApi();
  const [state, setState] = useState<Purge>({ phase: 'idle' });

  async function run() {
    setState({ phase: 'working' });
    let result: PurgeResult;
    try { result = await api.purgeExpired(); } catch { result = { ok: false, status: 0 }; }
    setState({ phase: 'done', result });
    if (result.ok && result.purged > 0) onDone();
  }

  const busy = state.phase === 'working';
  return (
    <section aria-labelledby="purge-h" className="card">
      <h2 id="purge-h">{t.heading}</h2>
      <p className="muted">{onSupabase ? st.purgeIntro : t.intro}</p>
      {state.phase === 'asking' ? (
        <div role="group" aria-label={onSupabase ? st.purgeConfirm : t.confirm}>
          <p>{onSupabase ? st.purgeConfirm : t.confirm}</p>
          <button type="button" className="btn primary" onClick={() => void run()}>{t.confirmYes}</button>{' '}
          <button type="button" className="btn" onClick={() => setState({ phase: 'idle' })}>{t.cancel}</button>
        </div>
      ) : (
        <p><button type="button" className="btn" disabled={busy} onClick={() => setState({ phase: 'asking' })}>{busy ? t.working : t.button}</button></p>
      )}
      {state.phase === 'done' && !state.result.ok && <p role="alert" className="error">{t.error}</p>}
      {state.phase === 'done' && state.result.ok && (
        <div role="status">
          <p>{state.result.purged === 0 && state.result.failed === 0 && !state.result.driveError ? t.none : state.result.purged > 0 ? t.done(state.result.purged) : null}</p>
          {state.result.more && <p>{t.more}</p>}
          {state.result.failed > 0 && <p>{t.failed(state.result.failed)}</p>}
          {state.result.driveError && <p>{onSupabase ? st.purgeError : t.driveError}</p>}
        </div>
      )}
    </section>
  );
}

/** The supervisor sets each cohort's first day; periods of 14 days follow from it. */
function SchedulePanel() {
  const t = useT().submissions.review;
  const api = useReportsApi();
  const id = useId();
  const [cohorts, setCohorts] = useState<CohortSchedule[] | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [note, setNote] = useState<Record<string, 'saved' | 'error'>>({});

  useEffect(() => {
    let live = true;
    api.cohortSchedules().then((c) => { if (live) { setCohorts(c); setDraft(Object.fromEntries(c.map((x) => [x.id, x.start ?? '']))); } }, () => { if (live) setCohorts([]); });
    return () => { live = false; };
  }, [api]);

  if (!cohorts || cohorts.length === 0) return null;
  const save = async (c: CohortSchedule) => {
    const v = draft[c.id] ?? '';
    let ok = false;
    try { ok = await api.setSubmissionStart(c.id, v === '' ? null : v); } catch { ok = false; }
    setNote((n) => ({ ...n, [c.id]: ok ? 'saved' : 'error' }));
    if (ok) setCohorts((cs) => cs?.map((x) => (x.id === c.id ? { ...x, start: v === '' ? null : v } : x)) ?? cs);
  };
  return (
    <section aria-labelledby={id} className="card">
      <h2 id={id}>{t.scheduleHeading}</h2>
      <p className="muted">{t.scheduleIntro}</p>
      {cohorts.map((c) => (
        <div key={c.id} className="row">
          <label htmlFor={`${id}-${c.id}`}>{t.startLabel(c.name)}</label>
          <input
            id={`${id}-${c.id}`} type="date" value={draft[c.id] ?? ''}
            onChange={(e) => { const v = e.target.value; setDraft((d) => ({ ...d, [c.id]: v })); setNote((n) => { const { [c.id]: _, ...rest } = n; return rest; }); }}
          />
          <button type="button" className="btn" onClick={() => void save(c)}>{t.save}</button>
          {!c.start && !note[c.id] && <span className="muted">{t.notSet}</span>}
          {note[c.id] === 'saved' && <span role="status">{t.saved}</span>}
          {note[c.id] === 'error' && <span role="alert" className="error">{t.saveError}</span>}
        </div>
      ))}
    </section>
  );
}

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; rows: ReviewRow[] };

export function ReportsListPage() {
  const s = useT();
  const t = s.reportsReview;
  const api = useReportsApi();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  const sub = s.submissions;
  const [store, setStore] = useState<'drive' | 'supabase'>('drive');
  const [kind, setKind] = useState<Kind | ''>('');
  const [period, setPeriod] = useState('');
  const [lateOnly, setLateOnly] = useState(false);

  useEffect(() => {
    let live = true;
    (api.store?.() ?? Promise.resolve(null)).then((x) => { if (live && x) setStore(x); }, () => {});
    return () => { live = false; };
  }, [api]);

  useEffect(() => {
    let live = true;
    setState({ status: 'loading' });
    api.listForReview().then((rows) => live && setState({ status: 'ready', rows }), () => live && setState({ status: 'error' }));
    return () => { live = false; };
  }, [api, tick]);

  return (
    <div>
      <p><Link to="/supervisor">{s.auth.supervisorLink}</Link></p>
      <h1>{t.heading}</h1>
      <p className="muted">{t.intro}</p>
      <DriveStatusPanel store={store} />
      <SchedulePanel />
      <PurgePanel onDone={reload} store={store} />
      {state.status === 'loading' && <p>{s.common.loading}</p>}
      {state.status === 'error' && (
        <div>
          <p role="alert" className="error">{t.loadError}</p>
          <button type="button" className="btn" onClick={reload}>{s.common.retry}</button>
        </div>
      )}
      {state.status === 'ready' && state.rows.length > 0 && (
        <fieldset className="row">
          <legend className="visually-hidden">{sub.review.filterKind}</legend>
          <label>{sub.review.filterKind}{' '}
            <select value={kind} onChange={(e) => setKind(e.target.value as Kind | '')}>
              <option value="">{sub.review.all}</option>
              {KINDS.map((k) => <option key={k} value={k}>{sub.kinds[k]}</option>)}
            </select>
          </label>
          <label>{sub.review.filterPeriod}{' '}
            <select value={period} onChange={(e) => setPeriod(e.target.value)}>
              <option value="">{sub.review.all}</option>
              {[...new Set(state.rows.flatMap((r) => (r.periodStart ? [r.periodStart] : [])))].sort().reverse().map((p) => (
                <option key={p} value={p}>{sub.periodOption(p, dueDay(p))}</option>
              ))}
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={lateOnly} onChange={(e) => setLateOnly(e.target.checked)} /><span>{sub.review.filterLate}</span></label>
        </fieldset>
      )}
      {state.status === 'ready' && (() => {
        const shown = state.rows.filter((r) => (!kind || r.kind === kind) && (!period || r.periodStart === period) && (!lateOnly || r.late));
        return state.rows.length === 0 ? <p>{t.empty}</p> : shown.length === 0 ? <p>{sub.review.noneMatch}</p> : (
        <div className="table-scroll">
          <table>
            <caption className="visually-hidden">{t.heading}</caption>
            <thead>
              <tr>
                <th scope="col">{t.colTitle}</th>
                <th scope="col">{t.colStudent}</th>
                <th scope="col">{sub.review.colKind}</th>
                <th scope="col">{sub.review.colPeriod}</th>
                <th scope="col">{t.colDate}</th>
                <th scope="col">{t.colStatus}</th>
                <th scope="col">{t.colFlags}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const n = total(r);
                const rules = Object.entries(r.summary).filter(([, v]) => v.found > 0);
                return (
                  <tr key={r.id}>
                    <th scope="row"><Link to={`/supervisor/reports/${r.id}`}>{r.title}</Link></th>
                    <td>{r.studentName}</td>
                    <td>{r.kind ? sub.kinds[r.kind] : ''}</td>
                    <td>{r.periodStart ? sub.periodOption(r.periodStart, dueDay(r.periodStart)) : ''}{r.late && <> <span className="badge">{sub.lateTag}</span></>}</td>
                    <td>{r.createdAt.slice(0, 10)}<div className="muted">{t.deleteAfter(r.deleteAfter)}</div></td>
                    <td>{r.status === 'reviewed' ? t.statusReviewed : t.statusSubmitted}</td>
                    <td>
                      {n === 0 ? t.flagsNone : (
                        <>
                          <div>{t.flagsTotal(n)}</div>
                          <div className="muted">{rules.map(([rule, v]) => `${s.reports.rules[rule] ?? rule} ×${v.found}`).join('、')}</div>
                          {n >= HEAVY && <span className="badge">{t.flagsHeavy}</span>}
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        );
      })()}
    </div>
  );
}
