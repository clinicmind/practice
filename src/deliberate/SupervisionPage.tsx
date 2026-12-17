import { Link } from 'react-router-dom';
import { useT } from '../i18n';
import { usePageMeta } from '../seo/PageMeta';

/**
 * "Bring this to supervision" (Rousmaniere, chapters 13 and 14): a sheet the student fills in by hand — what they are
 * practising, a short recording segment, one skill to rehearse, how feedback will be given, practice until next time —
 * and a short section for supervisors on building practice time into supervision. Printable; nothing is stored.
 */
export function SupervisionPage() {
  const s = useT();
  const v = s.deliberate.supervision;
  usePageMeta(`${v.heading} · ${s.appName}`, undefined);
  return (
    <div className="sv-page">
      <h1>{v.heading}</h1>
      <p className="lede">{v.lede}</p>
      <p className="no-print"><button type="button" className="btn" onClick={() => window.print()}>{v.print}</button></p>

      <section className="sv-sheet" aria-labelledby="sv-student">
        <h2 id="sv-student">{v.studentHeading}</h2>
        {v.fields.map((f) => (
          <div key={f.title} className="sv-field">
            <h3>{f.title}</h3>
            <p className="sv-prompt">{f.prompt}</p>
            {f.note && <p className="sv-note">{f.note}</p>}
            {/* A box to write in by hand. It holds no text, so it is hidden from screen readers. */}
            <div className="sv-box" aria-hidden="true" />
          </div>
        ))}
        <p className="sv-boundary">{v.boundary}</p>
      </section>

      <section className="sv-supervisors" aria-labelledby="sv-supervisor">
        <h2 id="sv-supervisor">{v.supervisorHeading}</h2>
        <p>{v.supervisorLede}</p>
        {v.supervisorPoints.map((p) => (
          <div key={p.title} className="sv-point">
            <h3>{p.title}</h3>
            <p>{p.body}</p>
          </div>
        ))}
        <h3>{v.agendaHeading}</h3>
        <ul className="sv-agenda">{v.agenda.map((a) => <li key={a}>{a}</li>)}</ul>
        <p className="muted dp-sheet-source">{v.source}</p>
      </section>

      <p className="no-print"><Link to="/practice">{v.back}</Link></p>
    </div>
  );
}
