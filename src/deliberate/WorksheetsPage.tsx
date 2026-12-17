import { Link } from 'react-router-dom';
import { useT } from '../i18n';
import { usePageMeta } from '../seo/PageMeta';

/**
 * Printable worksheets for practice away from the site (Rousmaniere, chapters 9 to 11 and 13): attunement on the
 * student's own recording (see, hear, feel as separate sheets), role-play, an endurance ladder of fictional client
 * lines, and three sheets on the approach being learnt. The site takes no recordings, so these stay on paper.
 * Nothing is stored.
 */
export function WorksheetsPage() {
  const s = useT();
  const w = s.deliberate.worksheets;
  usePageMeta(`${w.heading} · ${s.appName}`, undefined);
  return (
    <div className="dp-sheets">
      <h1>{w.heading}</h1>
      <p className="lede">{w.lede}</p>
      <div className="no-print">
        <p><button type="button" className="btn" onClick={() => window.print()}>{w.print}</button></p>
        <nav aria-label={w.contents} className="dp-contents">
          <ul>
            {w.groups.map((g) => (
              <li key={g.id}>
                {/* The browser scrolls to the group; focus follows, so keyboard and screen-reader users land there too. */}
                <a href={`#dp-ws-${g.id}`} onClick={() => setTimeout(() => document.getElementById(`dp-ws-${g.id}`)?.focus(), 0)}>{g.title}</a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      {w.groups.map((g) => (
        <section key={g.id} className="dp-sheet-group" aria-labelledby={`dp-ws-${g.id}`}>
          <h2 id={`dp-ws-${g.id}`} tabIndex={-1}>{g.title}</h2>
          {g.sheets.map((sheet) => (
            <section key={sheet.title} className="dp-sheet">
              <h3>{sheet.title}</h3>
              <p className="dp-sheet-before">{sheet.before}</p>
              {sheet.links && (
                <ul className="dp-sheet-links">
                  {sheet.links.map((l) => <li key={l.to}><Link to={l.to}>{l.label}</Link></li>)}
                </ul>
              )}
              {sheet.lines && (
                <figure className="dp-ladder">
                  <figcaption className="dp-ladder-h">{w.linesLabel}</figcaption>
                  <ol>
                    {sheet.lines.map((line) => (
                      <li key={line.text}>
                        <span className="dp-ladder-who">{line.who}</span>
                        <span className="dp-ladder-text">{line.text}</span>
                        <span className="dp-ladder-cue">{line.cue}</span>
                      </li>
                    ))}
                  </ol>
                </figure>
              )}
              <ol>{sheet.steps.map((step) => <li key={step}>{step}</li>)}</ol>
              {sheet.note && <p className="dp-sheet-note">{sheet.note}</p>}
              <p className="muted dp-sheet-source">{sheet.source}</p>
            </section>
          ))}
        </section>
      ))}
      <p className="dp-evidence">{w.evidence}</p>
      <p className="no-print"><Link to="/practice">{w.back}</Link></p>
    </div>
  );
}
