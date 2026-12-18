import { useEffect, useState } from 'react';
import { useRecordEvent } from '../events/EventsContext';
import { Link } from 'react-router-dom';
import { LEVELS, type Level, type ModuleBundle } from '../content/schema';
import { useT } from '../i18n';
import { levelPassed } from '../progress/rules';
import type { Attempt } from '../progress/types';
import { modulePath } from '../stages';
import { Confetti } from './Confetti';
import { useGrowth } from './GrowthContext';
import { levelMoment } from './moment';
import { loadMoments, markMoment } from './storage';

/**
 * The completion moment at the end of a level that is now held (plan 3.6). Two registers:
 * a skills module gets a warm card (confetti the first time, never under reduced motion), one specific line and the
 * student's own best answer; a calm module (ethics, virtues) gets a quiet card with no confetti and no sound.
 */
export function GrowthMoment({ stage, slug, level, bundle, attempts }: { stage: string; slug: string; level: Level; bundle: ModuleBundle; attempts: Attempt[] }) {
  const s = useT();
  const g = s.growth.moment;
  const { storage } = useGrowth();
  const key = `${stage}/${slug}/${level}`;
  const held = levelPassed(attempts, bundle.drills, level);
  // Read without writing, so React's double render in development cannot swallow the first time.
  const [fresh] = useState(() => !loadMoments(storage).includes(key));
  const record = useRecordEvent();
  useEffect(() => { if (held && markMoment(storage, key)) record({ kind: 'moment_shown', itemId: slug, label: level }); }, [held, storage, key, slug, level, record]);
  if (!held) return null;
  const m = levelMoment({ slug, level, drills: bundle.drills, attempts });
  if (m.calm) {
    return (
      <section className="growth-calm" aria-labelledby="growth-moment-h">
        <h2 id="growth-moment-h">{g.calmHeading}</h2>
        <p>{g.calmText}</p>
        <p><Link to={modulePath(stage, slug, 'reflect')}>{g.calmReflect}</Link></p>
        <p className="muted">{g.calmSupport}</p>
      </section>
    );
  }
  const moduleDone = LEVELS.every((lv) => levelPassed(attempts, bundle.drills, lv));
  return (
    <section className="growth-moment" aria-labelledby="growth-moment-h">
      {fresh && <Confetti />}
      <h2 id="growth-moment-h">{moduleDone ? g.moduleHeading(bundle.meta.title) : g.levelHeading(s.levels[level])}</h2>
      {m.topCriterion && <p>{g.skillLine(m.topCriterion)}</p>}
      {m.best && (
        <figure className="growth-quote">
          <figcaption className="muted">{g.bestLabel}</figcaption>
          <blockquote>{m.best.response}</blockquote>
        </figure>
      )}
      <p><Link to="/practice/growth">{g.growthLink}</Link></p>
    </section>
  );
}
