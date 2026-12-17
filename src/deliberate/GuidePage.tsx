import { Link } from 'react-router-dom';
import { Illustration } from '../illustrations/Illustration';
import { useT } from '../i18n';
import { usePageMeta } from '../seo/PageMeta';
import { useStudio } from '../studio/StudioContext';

/** Six ideas from the deliberate-practice literature, in our own words, each with how strong its evidence is. */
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
      <p className="dp-warmup"><Link to="/practice/warmup">{s.deliberate.warmup.guideLink}</Link> · <Link to="/practice/worksheets">{s.deliberate.worksheets.guideLink}</Link>
        {studio && <> · <Link to="/practice/studio">{s.deliberate.studioLink}</Link></>}</p>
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
      <p className="muted">{g.note}</p>
      <p><Link to="/practice/log">{g.toLog}</Link> · <Link to="/">{g.home}</Link></p>
    </div>
  );
}
