import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useT } from '../i18n';
import { usePageMeta } from '../seo/PageMeta';
import { useLandingStages } from './useLandingStages';

/**
 * What a first-time visitor sees (signed out, self-study not chosen) on the home page and on a public stage or module
 * address: what this is, what it is not, and the way in. The text is in the `landing` strings.
 */
export function Landing() {
  const s = useT();
  const t = s.landing;
  const { startGuest } = useAuth();
  const { pathname, search } = useLocation();
  const stages = useLandingStages();
  // The home page carries the site's own title and description. A stage or module address keeps the page head its
  // own static file gave it (scripts/seo.ts).
  const home = pathname === '/';
  usePageMeta(home ? t.metaTitle : undefined, t.metaDescription);
  return (
    <div className="landing">
      <h1>{t.heading}</h1>
      <p className="lede">{t.lede}</p>
      <p className="landing-actions">
        <button type="button" className="btn primary" onClick={startGuest}>{s.guest.start}</button>
        <Link className="btn" to="/login" state={{ from: pathname + search }}>{s.guest.classLogin}</Link>
      </p>
      <p className="muted">{s.guest.limits}</p>
      <p className="muted">{t.classHelp}</p>

      {stages.status === 'ready' && stages.stages.length > 0 && (
        <section>
          <h2 id="landing-stages">{t.stagesHeading}</h2>
          <ul className="landing-stages" aria-labelledby="landing-stages">
            {stages.stages.map((x) => (
              <li key={x.stage}>
                <span className="module-title">{x.title}</span>{' '}
                <span className="muted stage-count">{t.stageModules(x.modules)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 id="landing-how">{t.howHeading}</h2>
        <ol className="landing-steps" aria-labelledby="landing-how">
          {t.how.map((line) => <li key={line}>{line}</li>)}
        </ol>
      </section>

      <section>
        <h2 id="landing-not">{t.notHeading}</h2>
        <ul aria-labelledby="landing-not">
          {t.not.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </section>

      <section>
        <h2 id="landing-fiction">{t.fictionHeading}</h2>
        <p>{t.fiction}</p>
      </section>
    </div>
  );
}
