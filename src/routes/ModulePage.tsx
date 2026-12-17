import { Suspense } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useExtrasEnabled } from '../extras/ExtrasContext';
import { LazyCompareCheck } from '../extras/lazy';
import { LEVELS, isDecision } from '../content/schema';
import { useT } from '../i18n';
import { describeText } from '../seo/describe';
import { usePageMeta } from '../seo/PageMeta';
import { itemMet, levelPassed } from '../progress/rules';
import { Meter } from '../components/Meter';
import { Illustration, LEVEL_ICONS, MODULE_ART } from '../illustrations/Illustration';
import { modulePath } from '../stages';
import { useGrowth } from '../growth/GrowthContext';
import { LevelRing } from '../growth/Rings';
import { FallbackNotice, useGate } from './ModuleGate';

export function ModulePage() {
  const s = useT();
  const t = s.module;
  const { stage, slug, bundle, attempts, decisions, levels, unreviewed } = useGate();
  const extras = useExtrasEnabled();
  const growth = useGrowth().enabled;
  const notice = (useLocation().state as { notice?: string } | null)?.notice;
  usePageMeta(`${bundle.meta.title} · ${s.appName}`, describeText(bundle.meta.intro));
  return (
    <div>
      <h1 className={MODULE_ART[slug] ? 'with-icon' : undefined}>
        {MODULE_ART[slug] && <Illustration name={MODULE_ART[slug]!} className="level-icon module-icon" sizes="4rem" />}
        <span>{bundle.meta.title}</span>
      </h1>
      {unreviewed && <p><span className="badge">{s.stage.unreviewed}</span></p>}
      <FallbackNotice />
      {notice && <p role="status" className="notice">{notice}</p>}
      <p className="lede">{bundle.meta.intro}</p>

      <section aria-labelledby="wt-h">
        <h2 id="wt-h">{t.walkthrough}</h2>
        <ul className="sessions">
          {bundle.sessions.map((s) => {
            const ds = s.turns.filter(isDecision);
            const done = ds.every((d) => decisions.some((x) => x.sessionId === s.id && x.decisionId === d.id));
            return (
              <li key={s.id}>
                <Link to={modulePath(stage, slug, 'walkthrough', s.id)}>{t.sessionLabel(s.title, done)}</Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="pr-h">
        <h2 id="pr-h">{t.practice}</h2>
        <p className="muted">{t.passRule}</p>
        <ul className="levels">
          {LEVELS.map((lv, i) => {
            const inLevel = bundle.drills.filter((d) => d.level === lv);
            const met = inLevel.filter((d) => itemMet(attempts, d.id)).length;
            const open = levels.includes(lv);
            return (
              <li key={lv} className={open ? 'level-open' : 'level-locked'}>
                <Illustration name={LEVEL_ICONS[lv]} className="level-icon" sizes="3rem" />
                {growth ? <LevelRing met={met} /> : <Meter met={met} total={inLevel.length} />}
                {open ? (
                  <Link className="level-name" to={modulePath(stage, slug, 'drills', lv)}>{t.levelLine(s.levels[lv])}</Link>
                ) : (
                  <span className="level-name">{t.levelLine(s.levels[lv])}</span>
                )}{' '}
                <span>{t.met(met, inLevel.length)}</span>{' '}
                {open ? (
                  levelPassed(attempts, bundle.drills, lv) && <span className="badge">{t.passed}</span>
                ) : (
                  <>
                    <span className="badge">{t.levelLocked}</span>
                    <span className="muted"> {t.levelLockedReason(s.levels[LEVELS[i - 1]])}</span>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {extras && LazyCompareCheck && (
        <Suspense fallback={null}>
          <LazyCompareCheck stage={stage} slug={slug} bundle={bundle} />
        </Suspense>
      )}

      <p className="reflect-link">
        <Link to={modulePath(stage, slug, 'reflect')}>{t.reflectLink}</Link>
      </p>
    </div>
  );
}
