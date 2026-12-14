import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../../i18n';
import { KINDS, dueDay, isPastDue } from '../../reports/periods';
import { useReportsApi, type ReportRow, type Schedule } from '../../reports/ReportsContext';

export function ReportsPage() {
  const t = useT();
  const s = t.reports;
  const api = useReportsApi();
  const [rows, setRows] = useState<ReportRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const sub = t.submissions;

  useEffect(() => {
    let live = true;
    api.list().then((r) => { if (live) setRows(r); }, () => { if (live) setFailed(true); });
    api.mySchedule().then((x) => { if (live) setSchedule(x); }, () => {});
    return () => { live = false; };
  }, [api]);

  const remove = async (id: string) => {
    setDeleteFailed(false);
    let ok = false;
    try { ok = await api.remove(id); } catch { ok = false; }
    if (ok) { setRows((r) => r?.filter((x) => x.id !== id) ?? r); setAsking(null); }
    else setDeleteFailed(true);
  };

  const current = schedule?.start && schedule.current ? schedule.current : null;
  // Newest period first; reports with no period (older ones, or no schedule) last, without a heading of their own unless others exist.
  const groups = new Map<string, ReportRow[]>();
  for (const r of rows ?? []) {
    const key = r.periodStart ?? '';
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const keys = [...groups.keys()].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : b.localeCompare(a)));
  const headed = keys.some((k) => k !== '');

  const item = (r: ReportRow) => {
    const locked = !!r.periodStart && isPastDue(r.periodStart);
    return (
      <li key={r.id}>
        <Link to={`/reports/${r.id}`}>{r.title}</Link>
        {r.kind && <span className="muted"> · {sub.kinds[r.kind]}</span>}
        {r.late && <span className="badge"> {sub.lateTag}</span>}
        <span className="muted">{r.createdAt.slice(0, 10)}</span>
        {locked ? (
          <span className="muted">{sub.pastDue}</span>
        ) : asking === r.id ? (
          <div className="row">
            <p role="alert">{s.list.deletePrompt}</p>
            <button type="button" className="btn" onClick={() => void remove(r.id)}>{s.list.confirmDelete}</button>
            <button type="button" className="btn" onClick={() => { setAsking(null); setDeleteFailed(false); }}>{s.list.cancel}</button>
          </div>
        ) : (
          <button type="button" className="btn" onClick={() => { setAsking(r.id); setDeleteFailed(false); }}>{s.list.delete}</button>
        )}
      </li>
    );
  };

  return (
    <div>
      <h1>{s.heading}</h1>
      <p><Link to="/reports/new">{s.newReport}</Link></p>
      {current && rows && (
        <section aria-labelledby="this-period">
          <h2 id="this-period">{sub.schedule.heading}</h2>
          <p>{sub.schedule.range(current, dueDay(current))} · {sub.schedule.due(dueDay(current))}</p>
          <ul>
            {KINDS.map((k) => {
              const done = rows.some((r) => r.periodStart === current && r.kind === k);
              return <li key={k}>{sub.kinds[k]}: {done ? sub.schedule.submitted : sub.schedule.missing}</li>;
            })}
          </ul>
        </section>
      )}
      {failed && <p role="alert" className="error">{s.loadError}</p>}
      {!failed && rows === null && <p className="muted">{t.common.loading}</p>}
      {rows && rows.length === 0 && <p>{s.empty}</p>}
      {rows && rows.length > 0 && keys.map((k) => (
        <section key={k || 'none'}>
          {headed && <h2>{k ? sub.schedule.range(k, dueDay(k)) : sub.schedule.noPeriod}</h2>}
          <ul className="sessions">{groups.get(k)!.map(item)}</ul>
        </section>
      ))}
      {deleteFailed && <p role="alert" className="error">{s.list.deleteError}</p>}
    </div>
  );
}
