import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useT } from '../i18n';
import { modulePath } from '../stages';
import { NOT_FOR_CHECK_IN } from './calm';
import { useGrowth } from './GrowthContext';
import { nextStep, type NextStep } from './nextStep';
import { weeklyRhythm } from './rhythm';
import { dueCheckIns, reviewStates } from './schedule';
import { useGrowthData, type GrowthData } from './useGrowthData';
import type { Strings } from '../i18n/en';

export function stepText(step: NextStep, s: Strings): { line: string; why: string; to?: string; title?: string } {
  const n = s.growth.next;
  switch (step.kind) {
    case 'walkthrough': return { line: n.walkthrough(step.title, step.sessionTitle), why: n.walkthroughWhy, to: modulePath(step.stage, step.slug, 'walkthrough', step.sessionId), title: step.title };
    case 'level': return { line: n.level(step.title, s.levels[step.level], step.left), why: step.criterion ? n.levelWhy(step.criterion) : n.levelWhyNone, to: modulePath(step.stage, step.slug, 'drills', step.level), title: step.title };
    case 'calm': return { line: n.calm(step.title), why: n.calmWhy, to: modulePath(step.stage, step.slug), title: step.title };
    default: return { line: n.done, why: '' };
  }
}

export function dueFor(data: GrowthData, now = new Date()): string[] {
  const candidates = data.items.filter((i) => !NOT_FOR_CHECK_IN.has(i.slug)).map((i) => ({ itemId: i.drill.id, skill: `${i.stage}/${i.drill.skill}` }));
  return dueCheckIns({ candidates, states: reviewStates(data.attempts, data.checkIns), now });
}

/** The growth card on the student's home page: this week, who would like to check in, and one next step. */
export function GrowthHomeCard() {
  const { enabled } = useGrowth();
  const { status } = useAuth();
  // Students only (a supervisor has no practice of their own); with the switch off nothing below runs at all.
  if (!enabled || (status !== 'student' && status !== 'local' && status !== 'guest')) return null;
  return <Card />;
}

function Card() {
  const s = useT();
  const c = s.growth.card;
  const state = useGrowthData();
  if (state.status !== 'ready') return null;
  const d = state.data;
  const goal = d.settings.goal;
  const week = goal ? weeklyRhythm({ activity: d.activity, goal, paused: d.settings.paused ?? [], now: new Date(), weeks: 1 }).thisWeek : undefined;
  const due = dueFor(d).length;
  const step = stepText(nextStep({ modules: d.modules, attempts: d.attempts, decisions: d.decisions }), s);
  return (
    <section className="card growth-card" aria-labelledby="growth-card-h">
      <h2 id="growth-card-h">{c.heading}</h2>
      {week ? (
        <p>{c.sessions(week.sessions, week.goal)} {week.met && c.met}</p>
      ) : (
        <p>{c.noGoal} <Link to="/practice/growth#growth-goal-h">{c.chooseGoal}</Link></p>
      )}
      {due > 0 && <p>{c.checkIns(due)} <Link to="/practice/review">{c.startCheckIns}</Link></p>}
      <h3>{c.nextHeading}</h3>
      <p className="growth-next">{step.line}{step.why && <> <span className="muted">{step.why}</span></>}</p>
      {step.to && step.title && <p><Link className="btn primary growth-go" to={step.to}>{s.growth.next.go(step.title)}</Link></p>}
      <p className="muted growth-note">{s.growth.next.note}</p>
      <p><Link to="/practice/growth">{c.open}</Link></p>
    </section>
  );
}
