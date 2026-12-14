import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { LEVELS } from '../content/schema';
import { loadCompareResults } from '../extras/compareCheck';
import { useCourse } from '../extras/useCourse';
import { useT } from '../i18n';
import { levelPassed } from '../progress/rules';
import { Illustration } from '../illustrations/Illustration';
import { ErrorBlock } from '../routes/ModuleGate';
import { DotRow, PairBars, RateChart } from './charts';
import { calibration, weeklyDiscrimination, type CompareRound } from './discrimination';
import { learningCurves } from './curves';
import { one, pct, skillName } from './format';
import { retention } from './retention';
import { enoughData } from './stats';

/**
 * "My progress": measures worked out from what the student has already done. Nothing new is collected.
 * Attempts come from wherever the student's progress lives (this browser, or the cloud when signed in);
 * "compare two responses" results only ever exist in this browser.
 */
export function ProgressPage() {
  const s = useT();
  const e = s.evidence;
  const x = e.student;
  const course = useCourse();

  const m = useMemo(() => {
    if (course.status !== 'ready') return null;
    const { items, attempts } = course.data;
    const info = new Map(items.map((i) => [i.drill.id, { skill: i.drill.skill, level: i.drill.level }]));
    const bundles = new Map(items.map((i) => [`${i.stage}/${i.slug}`, i.bundle]));
    const rounds: CompareRound[] = Object.entries(loadCompareResults()).map(([moduleKey, r]) => ({ moduleKey, ...r }));
    const selfPassed = (key: string) => {
      const b = bundles.get(key);
      return !!b && LEVELS.some((lv) => levelPassed(attempts, b.drills, lv));
    };
    return {
      count: attempts.length,
      retention: retention(attempts),
      weekly: weeklyDiscrimination(rounds),
      calibration: calibration(rounds, selfPassed),
      curves: learningCurves(attempts, (id) => info.get(id)),
    };
  }, [course]);

  if (course.status === 'loading') return <p>{s.common.loading}</p>;
  if (course.status === 'error') return <ErrorBlock message={x.loadError} onRetry={course.reload} />;
  if (!m) return null;

  const wk = m.weekly;
  const cal = m.calibration;
  return (
    <div className="evidence">
      <h1>{x.heading}</h1>
      <p className="lede">{x.lede}</p>
      <p className="muted">{x.localNote}</p>
      {!enoughData(m.count) && <Illustration name="empty-progress" className="empty-art" sizes="15rem" />}
      {m.count === 0 && <p role="status" className="starter">{x.noAttempts}</p>}

      <section className="card ev-card" aria-labelledby="ev-ret">
        <h2 id="ev-ret">{x.retention.heading}</h2>
        <Meaning shows={x.retention.shows} not={x.retention.notShows} />
        {m.retention.every((w) => !w.enough) && <p className="starter">{x.starter.retention(Math.max(...m.retention.map((w) => w.n)))}</p>}
        {m.retention.map((w) => {
          const label = e.windows[w.key];
          return (
            <div key={w.key} className="ev-row">
              <h3>{label}</h3>
              {w.enough ? (
                <>
                  <PairBars first={w.firstMean} later={w.laterMean} firstLabel={x.retention.first} laterLabel={x.retention.later}
                    label={x.retention.chart(label, one(w.firstMean), one(w.laterMean))} />
                  <p>{x.retention.row(one(w.firstMean), one(w.laterMean), w.n)}</p>
                </>
              ) : (
                <p className="ev-thin">{x.starter.soFar(w.n)}</p>
              )}
            </div>
          );
        })}
      </section>

      <section className="card ev-card" aria-labelledby="ev-dis">
        <h2 id="ev-dis">{x.discrimination.heading}</h2>
        <Meaning shows={x.discrimination.shows} not={x.discrimination.notShows} />
        {!enoughData(wk.n) ? (
          <p className="ev-thin">{x.starter.discrimination(wk.n)}</p>
        ) : (
          <>
            <p>{x.discrimination.total(wk.points.reduce((a, p) => a + p.correct, 0), wk.n)}</p>
            {wk.drawable && (
              <RateChart label={x.discrimination.chart} xCount={wk.points.filter((p) => p.enough).length}
                xLabels={wk.points.filter((p) => p.enough).map((p) => p.week.slice(5))}
                series={[{ label: x.discrimination.chart, points: wk.points.filter((p) => p.enough).map((p, i) => ({ x: i, y: p.rate })) }]} />
            )}
            <ul className="ev-list">
              {wk.points.map((p) => (
                <li key={p.week}>{p.enough ? x.discrimination.weekLabel(p.week, pct(p.rate), p.n) : x.discrimination.weekThin(p.week, p.n)}</li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="card ev-card" aria-labelledby="ev-cal">
        <h2 id="ev-cal">{x.calibration.heading}</h2>
        <Meaning shows={x.calibration.shows} not={x.calibration.notShows} />
        {cal.n === 0 ? (
          <p className="ev-thin">{x.calibration.none}</p>
        ) : !cal.enough ? (
          <p className="ev-thin">{x.starter.calibration(cal.n)}</p>
        ) : (
          <>
            <p>{x.calibration.summary(pct(cal.rate ?? 0), cal.n)}</p>
            {cal.weekly.drawable && (
              <RateChart label={x.calibration.chart} xCount={cal.weekly.points.filter((p) => p.enough).length}
                xLabels={cal.weekly.points.filter((p) => p.enough).map((p) => p.week.slice(5))}
                series={[{ label: x.calibration.chart, points: cal.weekly.points.filter((p) => p.enough).map((p, i) => ({ x: i, y: p.rate })) }]} />
            )}
          </>
        )}
      </section>

      <section className="card ev-card" aria-labelledby="ev-cur">
        <h2 id="ev-cur">{x.curves.heading}</h2>
        <Meaning shows={x.curves.shows} not={x.curves.notShows} />
        {m.curves.length === 0 && <p className="ev-thin">{x.starter.curves}</p>}
        {m.curves.map((g) => {
          const n = g.criteria[0].points.length;
          const name = x.curves.group(skillName(g.skill), e.levelName[g.level] ?? g.level);
          return (
            <div key={`${g.skill}/${g.level}`} className="ev-row">
              <h3>{name}</h3>
              <p className={enoughData(n) ? 'muted' : 'ev-thin'}>{enoughData(n) ? x.curves.enough(n) : x.curves.thin(n)}</p>
              {g.criteria.map((c, i) => {
                const label = `${name}, ${x.curves.criterion(i + 1)}`;
                return (
                  <div key={i} className="ev-crit">
                    <span className="ev-crit-name">{x.curves.criterion(i + 1)}</span>
                    <DotRow label={x.curves.chart(label)} dots={c.points.map((p) => ({ met: p.met === 1, text: x.curves.dot(p.no, p.met === 1) }))} />
                    <span className="muted">{x.curves.summary(c.points.filter((p) => p.met === 1).length, c.points.length)}</span>
                  </div>
                );
              })}
            </div>
          );
        })}
      </section>
      <p><Link to="/">{x.back}</Link></p>
    </div>
  );
}

function Meaning({ shows, not }: { shows: string; not: string }) {
  const e = useT().evidence;
  return (
    <dl className="ev-meaning">
      <dt>{e.shows}</dt><dd>{shows}</dd>
      <dt>{e.notShows}</dt><dd>{not}</dd>
    </dl>
  );
}
