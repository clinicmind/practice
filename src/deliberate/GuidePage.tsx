import { Link } from 'react-router-dom';
import { Illustration } from '../illustrations/Illustration';
import { useT } from '../i18n';
import { usePageMeta } from '../seo/PageMeta';
import { useStudio } from '../studio/StudioContext';

/**
 * Six ideas from the deliberate-practice literature, in our own words, each with how strong its evidence is; then "the
 * longer path": five points from the rest of Rousmaniere's book (chapters 1 to 7, 13 and 15 to 17), labelled the same way.
 */
export function GuidePage() {
  const s = useT();
  const g = s.deliberate.guide;
  const studio = useStudio().enabled;
  usePageMeta(`${g.heading} · ${s.appName}`, undefined);
  return (
    <div className="dp-guide">
      <Illustration name="practice-guide" className="dp-art" sizes="(min-width: 40rem) 18rem, 70vw" />
      <h1>{g.heading}</h1>
      <p className="lede">{g.lede}</p>
      <ul className="dp-links dp-links-top">
        <li><Link to="/practice/warmup">{s.deliberate.warmup.guideLink}</Link></li>
        <li><Link to="/practice/worksheets">{s.deliberate.worksheets.guideLink}</Link></li>
        <li><Link to="/practice/supervision">{s.deliberate.supervision.guideLink}</Link></li>
        <li><Link to="/practice/inner-game">{s.deliberate.innerGame.guideLink}</Link></li>
        {studio && <li><Link to="/practice/studio">{s.deliberate.studioLink}</Link></li>}
      </ul>
      <ol className="dp-ideas">
        {g.ideas.map((idea, i) => (
          <li key={idea.title} className="dp-idea">
            <span className="dp-n" aria-hidden="true">{i + 1}</span>
            <div>
              <h2>{idea.title}</h2>
              <p>{idea.body}</p>
              <p className="dp-try"><span className="dp-try-h">{g.tryLabel}</span>{idea.tryIt}</p>
              <p className="dp-evidence">{idea.evidence}</p>
            </div>
          </li>
        ))}
      </ol>
      <section className="dp-path" aria-labelledby="dp-path-h">
        <h2 id="dp-path-h">{g.pathHeading}</h2>
        <p>{g.pathLede}</p>
        <ul className="dp-path-list">
          {g.path.map((p) => (
            <li key={p.title} className="dp-path-item">
              <h3>{p.title}</h3>
              <p>{p.body}</p>
              <p className="dp-try"><span className="dp-try-h">{g.tryLabel}</span>{p.tryIt}</p>
              <p className="dp-evidence">{p.evidence}</p>
              <p className="muted dp-sheet-source">{p.source}</p>
            </li>
          ))}
        </ul>
      </section>
      <p className="muted">{g.note}</p>
      <p><Link to="/practice/log">{g.toLog}</Link> · <Link to="/">{g.home}</Link></p>
    </div>
  );
}
