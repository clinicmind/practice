import { Link } from 'react-router-dom';
import { useT } from '../i18n';
import { usePageMeta } from '../seo/PageMeta';

/**
 * Three printable worksheets for practice away from the site: a student's own recording, role-play in small steps,
 * and practice time inside supervision. The site takes no recordings, so these stay on paper. Nothing is stored.
 */
export function WorksheetsPage() {
  const s = useT();
  const w = s.deliberate.worksheets;
  usePageMeta(`${w.heading} · ${s.appName}`, undefined);
  return (
    <div className="dp-sheets">
      <h1>{w.heading}</h1>
      <p className="lede">{w.lede}</p>
      <p className="no-print"><button type="button" className="btn" onClick={() => window.print()}>{w.print}</button></p>
      {w.sheets.map((sheet) => (
        <section key={sheet.title} className="dp-sheet">
          <h2>{sheet.title}</h2>
          <p className="dp-sheet-before">{sheet.before}</p>
          <ol>{sheet.steps.map((step) => <li key={step}>{step}</li>)}</ol>
          <p className="muted dp-sheet-source">{sheet.source}</p>
        </section>
      ))}
      <p className="dp-evidence">{w.evidence}</p>
      <p className="no-print"><Link to="/practice">{w.back}</Link></p>
    </div>
  );
}
