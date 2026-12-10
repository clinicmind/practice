import { useMemo } from 'react';
import { RangeBar, RateChart } from '../../evidence/charts';
import { cohortCsv, cohortEvidence } from '../../evidence/cohort';
import { pct, signed, skillName } from '../../evidence/format';
import { enoughData } from '../../evidence/stats';
import { useT } from '../../i18n';
import type { CohortInfo, Course, StudentSummary } from '../../supervisor/api';
import type { TriageState } from './Triage';

/** Hands the browser a CSV to save. Kept apart so a test can replace it. */
export function downloadCsv(text: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Class evidence for the supervisor. Class totals only: students are counted, never named or ranked,
 * and the CSV holds summary numbers only. Reuses the attempts the triage blocks already loaded.
 */
export function EvidencePanel({ cohort, students, course, state }: { cohort: CohortInfo; students: StudentSummary[]; course: Course; state: TriageState }) {
  const s = useT();
  const e = s.evidence;
  const x = e.supervisor;
  const headingId = `evidence-${cohort.id}`;

  const ev = useMemo(() => {
    if (state.status !== 'ready') return null;
    const ids = new Set(students.map((st) => st.id));
    const info = new Map<string, { skill: string; level: string }>();
    for (const b of Object.values(course.bundles)) for (const d of b.drills) info.set(d.id, { skill: d.skill, level: d.level });
    return cohortEvidence(state.data.attempts.filter((a) => ids.has(a.userId)), (id) => info.get(id));
  }, [state, students, course]);

  return (
    <section aria-labelledby={headingId} className="ev-panel">
      <h3 id={headingId}>{x.heading}</h3>
      <p className="muted">{x.intro}</p>
      {state.status === 'loading' && <p role="status">{x.loading}</p>}
      {state.status === 'error' && <p role="alert" className="error">{x.loadError}</p>}
      {ev && (
        <>
          <p>{x.participants(ev.participants)}</p>
          {!enoughData(ev.participants) && <p className="ev-thin">{x.tooFew(ev.participants)}</p>}

          <h4>{x.retention.heading}</h4>
          <dl className="ev-meaning">
            <dt>{e.shows}</dt><dd>{x.retention.shows}</dd>
            <dt>{e.notShows}</dt><dd>{x.retention.notShows}</dd>
          </dl>
          {ev.retention.map((r) => {
            const label = e.windows[r.key];
            return (
              <div key={r.key} className="ev-row">
                <h5>{x.retention.row(label, r.students, r.pairs)}</h5>
                {r.enough && r.median !== null && r.q1 !== null && r.q3 !== null ? (
                  <>
                    <RangeBar q1={r.q1} median={r.median} q3={r.q3} label={x.retention.chart(label, signed(r.median))} />
                    <p>{x.retention.summary(signed(r.median), signed(r.q1), signed(r.q3))}</p>
                    <p className="muted">{x.retention.split(r.lower, r.same, r.higher)}</p>
                  </>
                ) : (
                  <p className="ev-thin">{e.notEnough(r.students)}</p>
                )}
              </div>
            );
          })}

          <h4>{x.curves.heading}</h4>
          <dl className="ev-meaning">
            <dt>{e.shows}</dt><dd>{x.curves.shows}</dd>
            <dt>{e.notShows}</dt><dd>{x.curves.notShows}</dd>
          </dl>
          <ClassCurves curves={ev.curves} />

          <p className="muted">{x.discriminationNote}</p>
          <h4>{x.exportHeading}</h4>
          <p className="muted">{x.exportNote}</p>
          <p>
            <button type="button" className="btn" onClick={() => downloadCsv(cohortCsv(ev), `evidence-summary-${new Date().toISOString().slice(0, 10)}.csv`)}>
              {x.exportButton}
            </button>
          </p>
        </>
      )}
    </section>
  );
}

function ClassCurves({ curves }: { curves: ReturnType<typeof cohortEvidence>['curves'] }) {
  const s = useT();
  const e = s.evidence;
  const x = e.supervisor.curves;
  const drawable = curves.filter((g) => g.criteria.some((c) => c.drawable));
  if (drawable.length === 0) return <p className="ev-thin">{x.none}</p>;
  return (
    <details>
      <summary>{x.open}</summary>
      {drawable.map((g) => {
        const name = x.group(skillName(g.skill), e.levelName[g.level] ?? g.level);
        const maxNo = Math.max(...g.criteria.flatMap((c) => c.points.filter((p) => p.enough).map((p) => p.no)));
        const series = g.criteria.map((c, i) => ({
          label: x.criterion(i + 1),
          points: c.points.filter((p) => p.enough && c.drawable).map((p) => ({ x: p.no - 1, y: p.rate })),
        }));
        return (
          <div key={`${g.skill}/${g.level}`} className="ev-row">
            <h5>{name}</h5>
            <RateChart label={x.chart(name)} xCount={maxNo} xLabels={Array.from({ length: maxNo }, (_, i) => String(i + 1))}
              series={series.filter((sr) => sr.points.length > 0)} />
            <ul className="ev-legend">
              {g.criteria.map((c, i) => c.drawable && (
                <li key={i}>
                  <svg className="ev-swatch" width="26" height="10" viewBox="0 0 26 10" aria-hidden="true">
                    <line x1="1" x2="25" y1="5" y2="5" className="ev-line" strokeDasharray={['', '6 3', '2 3'][i]} />
                  </svg>
                  <strong>{x.criterion(i + 1)}</strong>:{' '}
                  {c.points.filter((p) => p.enough).map((p) => x.point(p.no, pct(p.rate), p.answers)).join('; ')}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </details>
  );
}

