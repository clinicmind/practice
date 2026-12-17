import { useId } from 'react';
import { Link } from 'react-router-dom';
import { useLocale, useT } from '../i18n';
import { Illustration } from '../illustrations/Illustration';
import { usePageMeta } from '../seo/PageMeta';
import { useStudio } from './StudioContext';
import { loadCopy } from './storage';
import { shortDate, useStudioContent } from './useCases';

/** /practice/studio: the three cases, and a short note on why the steps are what they are and how strong the evidence is. */
export function StudioIndexPage() {
  const s = useT();
  const { locale } = useLocale();
  const { storage } = useStudio();
  const content = useStudioContent();
  const whyId = useId();
  usePageMeta(content && `${content.ui.heading} · ${s.appName}`, undefined);
  if (!content) return <p role="status" className="muted">{s.common.loading}</p>;
  const { ui: t, cases } = content;
  return (
    <div className="studio studio-index">
      <Illustration name="module-formulation" className="studio-art" sizes="6rem" />
      <h1>{t.heading}</h1>
      <p className="lede">{t.lede}</p>
      <p className="studio-fiction">{t.fictional}</p>
      <p className="muted">{t.privacy}</p>
      <ul className="studio-cases">
        {cases.map((c) => {
          const copy = loadCopy(storage, c.id);
          return (
            <li key={c.id} className="card studio-case">
              <h2>{c.title}</h2>
              <p>{c.summary}</p>
              {copy && <p className="muted studio-case-saved">{t.savedOn(shortDate(copy.savedAt, locale))}</p>}
              <Link className="btn primary" to={`/practice/studio/${c.id}`}>{t.open}<span className="visually-hidden">: {c.title}</span></Link>
            </li>
          );
        })}
      </ul>
      <section className="studio-why" aria-labelledby={whyId}>
        <h2 id={whyId}>{t.why.heading}</h2>
        <ul>{t.why.points.map((p) => <li key={p}>{p}</li>)}</ul>
        <p className="studio-evidence">{t.why.evidence}</p>
        <h3>{t.why.refsHeading}</h3>
        <ol className="studio-refs">
          {t.why.refs.map((r) => <li key={r.text}>{r.text}{r.verify && <span className="muted"> {t.why.verifyNote}</span>}</li>)}
        </ol>
      </section>
      <p><Link to="/practice">{s.deliberate.worksheets.back}</Link></p>
    </div>
  );
}
