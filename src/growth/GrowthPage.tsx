import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLocale, useT } from '../i18n';
import { modulePath } from '../stages';
import { ErrorBlock } from '../routes/ModuleGate';
import { BADGES, earnedBadges } from './badges';
import { slugOfItem } from './calm';
import { useGrowth } from './GrowthContext';
import { dueFor, stepText } from './HomeCard';
import { weeklyIcs } from './ics';
import { nextStep } from './nextStep';
import { growthPoints } from './points';
import { revisionsAfterFeedback } from './afterFeedback';
import { useReleasedFeedback, useStudentFeedbackApi } from '../feedback/FeedbackContext';
import { useEventsRecorder, useRecordEvent } from '../events/EventsContext';
import { GOALS, weeklyRhythm, type GoalName } from './rhythm';
import { clearGrowth, loadSeen, markSeen, saveSettings } from './storage';
import { thenAndNow } from './thenNow';
import { PairView } from './ThenNow';
import { dayKey, fromDayKey, weekStart } from './time';
import { useGrowthData } from './useGrowthData';

const GOAL_NAMES = Object.keys(GOALS) as GoalName[];
type Where = 'goal' | 'rhythm' | 'reminder' | 'clear';
/** A polite live region per section, always in the page, so a change is announced where it happened. */
const Status = ({ where, status }: { where: Where; status: { where: Where; text: string } }) => <p role="status" className="growth-status">{status.where === where ? status.text : ''}</p>;

function download(name: string, text: string): boolean {
  if (typeof URL.createObjectURL !== 'function') return false;
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

/** /practice/growth: rhythm, goal and plan, growth points and what they mean, badges, then and now, the weekly reminder. */
export function GrowthPage() {
  const s = useT();
  const g = s.growth;
  const { locale } = useLocale();
  const { storage } = useGrowth();
  const [version, setVersion] = useState(0);
  const state = useGrowthData(version);
  const [seenBefore] = useState(() => loadSeen(storage));
  const [goalChoice, setGoalChoice] = useState<number | undefined>();
  const [plan, setPlan] = useState<string | undefined>();
  const [status, setStatus] = useState<{ where: Where; text: string }>({ where: 'goal', text: '' });
  const [weekday, setWeekday] = useState<number | undefined>();
  const [time, setTime] = useState<string | undefined>();
  const data = state.status === 'ready' ? state.data : undefined;
  // Released supervisor feedback, read the same way the feedback page reads it. Guests and local practice have none,
  // so they see neither the rule nor the badge (nothing to chase that they cannot reach).
  const feedbackApi = useStudentFeedbackApi();
  const released = useReleasedFeedback(feedbackApi);
  const revisions = useMemo(() => (data && released.status === 'ready' ? revisionsAfterFeedback(data.attempts, released.rows) : []), [data, released]);
  const earned = useMemo(() => (data ? earnedBadges({ attempts: data.attempts, decisions: data.decisions, reflections: data.reflections, modules: data.modules, revisions }) : []), [data, revisions]);
  const shown = BADGES.filter((b) => feedbackApi || b !== 'used-feedback');
  useEffect(() => { if (earned.length) markSeen(storage, earned); }, [earned, storage]);
  // Measuring (signed-in students only; nothing for guests): the page was opened, and each badge the first time it is seen.
  const recorder = useEventsRecorder();
  const record = useRecordEvent();
  const recorded = useRef(new Set<string>());
  useEffect(() => {
    if (recorded.current.has('view')) return;
    recorded.current.add('view');
    record({ kind: 'growth_view' });
  }, [record]);
  useEffect(() => {
    for (const b of earned) {
      if (seenBefore.includes(b) || recorded.current.has(b)) continue;
      recorded.current.add(b);
      record({ kind: 'badge_earned', label: b });
    }
  }, [earned, seenBefore, record]);

  if (state.status === 'loading') return <p>{s.common.loading}</p>;
  if (state.status === 'error') return <ErrorBlock message={g.page.loadError} onRetry={state.reload} />;
  const d = state.data;
  const settings = d.settings;
  const goal = goalChoice ?? settings.goal;
  const now = new Date();
  const thisWeek = dayKey(weekStart(now));
  const paused = settings.paused ?? [];
  const rhythm = settings.goal ? weeklyRhythm({ activity: d.activity, goal: settings.goal, paused, now }) : undefined;
  const points = growthPoints({ attempts: d.attempts, reflections: d.reflections, revisions });
  const today = points.days.find((x) => x.day === dayKey(now));
  const pairs = thenAndNow(d.attempts, { limit: 3 });
  const clientOf = (id: string) => d.items.find((i) => i.drill.id === id)?.drill.client;
  const titleOf = (id: string) => d.modules.find((m) => m.slug === slugOfItem(id));
  const step = stepText(nextStep({ modules: d.modules, attempts: d.attempts, decisions: d.decisions }), s);
  const due = dueFor(d).length;
  const lighter = settings.goal ? GOAL_NAMES.filter((n) => GOALS[n] < settings.goal!).pop() : undefined;
  const reminder = { weekday: weekday ?? settings.reminder?.weekday ?? 1, time: time ?? settings.reminder?.time ?? '18:00' };
  const fmtWeek = (k: string) => fromDayKey(k).toLocaleDateString(locale, { month: 'short', day: 'numeric' });
  const save = (patch: Parameters<typeof saveSettings>[1], where: Where, text: string) => { saveSettings(storage, patch); setVersion((v) => v + 1); setStatus({ where, text }); };

  return (
    <div className="growth-page">
      <h1>{g.page.heading}</h1>
      <p className="lede">{g.page.lede}</p>
      {recorder && <p className="muted">{g.page.measuring}</p>}

      <section className="card growth-card" aria-labelledby="growth-week-h">
        <h2 id="growth-week-h">{g.card.heading}</h2>
        {rhythm ? <p>{g.card.sessions(rhythm.thisWeek.sessions, rhythm.thisWeek.goal)} {rhythm.thisWeek.met && g.card.met}</p> : <p>{g.card.noGoal}</p>}
        {due > 0 && <p>{g.card.checkIns(due)} <Link to="/practice/review">{g.card.startCheckIns}</Link></p>}
        <h3>{g.card.nextHeading}</h3>
        <p className="growth-next">{step.line}{step.why && <> <span className="muted">{step.why}</span></>}</p>
        {step.to && step.title && <p><Link to={step.to}>{g.next.go(step.title)}</Link></p>}
      </section>

      <section aria-labelledby="growth-rhythm-h">
        <h2 id="growth-rhythm-h">{g.rhythm.heading}</h2>
        {rhythm ? (
          <>
            <ol className="growth-weeks" aria-label={g.rhythm.listLabel}>
              {rhythm.weeks.map((w) => (
                <li key={w.start} className={`growth-week ${w.state}`}>
                  <span className="visually-hidden">{g.rhythm.week(fmtWeek(w.start), g.rhythm.states[w.state], w.sessions)}</span>
                  <span aria-hidden="true" className="growth-week-date">{fmtWeek(w.start)}</span>
                </li>
              ))}
            </ol>
            <p>{g.rhythm.summary(rhythm.met, rhythm.counted)} {rhythm.rested > 0 && g.rhythm.rested(rhythm.rested)} {rhythm.paused > 0 && g.rhythm.pausedLine(rhythm.paused)}</p>
            <ul className="growth-legend" aria-hidden="true">
              {(['met', 'repaired', 'rest', 'paused', 'quiet'] as const).map((k) => <li key={k}><span className={`growth-week-key ${k}`} />{g.rhythm.states[k]}</li>)}
            </ul>
            <p className="muted">{g.rhythm.sessionMeans} {g.rhythm.restNote} {g.rhythm.repairNote}</p>
            {rhythm.suggestLower && lighter && (
              <div className="notice growth-suggest">
                <p>{g.rhythm.suggestLower}</p>
                <button type="button" className="btn" onClick={() => { setGoalChoice(GOALS[lighter]); save({ goal: GOALS[lighter] }, 'rhythm', g.goal.saved); }}>{g.rhythm.useLighter(g.goal.names[lighter])}</button>
              </div>
            )}
            {paused.includes(thisWeek)
              ? <button type="button" className="btn" onClick={() => save({ paused: paused.filter((p) => p !== thisWeek) }, 'rhythm', g.rhythm.unpausedNow)}>{g.rhythm.unpause}</button>
              : <button type="button" className="btn" onClick={() => save({ paused: [...paused, thisWeek] }, 'rhythm', g.rhythm.pausedNow)}>{g.rhythm.pause}</button>}
          </>
        ) : <p>{g.card.noGoal}</p>}
        <Status where="rhythm" status={status} />
      </section>

      <section aria-labelledby="growth-goal-h">
        <h2 id="growth-goal-h" tabIndex={-1}>{g.goal.heading}</h2>
        <p className="muted">{g.goal.lede}</p>
        <form onSubmit={(e) => { e.preventDefault(); save({ ...(goal ? { goal } : {}), plan: plan ?? settings.plan ?? '' }, 'goal', g.goal.saved); }}>
          <fieldset>
            <legend>{g.goal.legend}</legend>
            {GOAL_NAMES.map((n) => (
              <label key={n} className="check">
                <input type="radio" name="growth-goal" value={GOALS[n]} checked={goal === GOALS[n]} onChange={() => setGoalChoice(GOALS[n])} />
                <span>{g.goal.options[n]}</span>
              </label>
            ))}
          </fieldset>
          <div className="field">
            <label htmlFor="growth-plan">{g.goal.planLabel}</label>
            <p id="growth-plan-hint" className="muted">{g.goal.planHint}</p>
            <input id="growth-plan" type="text" aria-describedby="growth-plan-hint" maxLength={200} value={plan ?? settings.plan ?? ''} onChange={(e) => setPlan(e.target.value)} />
          </div>
          <button type="submit" className="btn primary">{g.goal.save}</button>
        </form>
        <Status where="goal" status={status} />
      </section>

      <section aria-labelledby="growth-points-h">
        <h2 id="growth-points-h">{g.points.heading}</h2>
        <p className="growth-total">{g.points.total(points.total)}</p>
        <h3>{g.points.todayHeading}</h3>
        <p>{g.points.today(today?.firstCriteria ?? 0, today?.improved ?? 0, today?.reflections ?? 0, today?.afterFeedback ?? 0)} {today && g.points.todayPoints(today.points)}</p>
        {today?.capped && <p className="muted">{g.points.capped}</p>}
        <h3>{g.points.means}</h3>
        <ul>{g.points.rules.map((r) => <li key={r}>{r}</li>)}{feedbackApi && <li>{g.points.feedbackRule}</li>}</ul>
        <p className="muted">{g.points.not}</p>
      </section>

      <section aria-labelledby="growth-badges-h">
        <h2 id="growth-badges-h">{g.badges.heading}</h2>
        <p className="muted">{g.badges.lede}</p>
        {earned.length === 0 ? <p>{g.badges.none}</p> : (
          <ul className="growth-badges">
            {earned.map((b) => (
              <li key={b} className="growth-badge">
                <span className="growth-badge-mark" aria-hidden="true" />
                <span>{g.badges.names[b]}</span>
                {!seenBefore.includes(b) && <>{' '}<span className="badge next">{g.badges.newLabel}</span></>}
              </li>
            ))}
          </ul>
        )}
        {earned.length < shown.length && (
          <details className="growth-ahead">
            <summary>{g.badges.ahead}</summary>
            <ul>{shown.filter((b) => !earned.includes(b)).map((b) => <li key={b}><strong>{g.badges.names[b]}.</strong> {g.badges.how[b]}</li>)}</ul>
          </details>
        )}
      </section>

      <section aria-labelledby="growth-thennow-h">
        <h2 id="growth-thennow-h">{g.thenNow.heading}</h2>
        {pairs.length === 0 ? <p className="muted">{g.thenNow.none}</p> : (
          <>
            <p className="muted">{g.thenNow.lede}</p>
            {pairs.map((p) => {
              const m = titleOf(p.itemId);
              return (
                <article key={p.itemId} className="card growth-pair-card" aria-label={m?.title ?? p.itemId}>
                  <PairView pair={p} client={clientOf(p.itemId)} />
                  {m && <p><Link to={modulePath(m.stage, m.slug, 'reflect')}>{g.thenNow.reflectLink(m.title)}</Link></p>}
                </article>
              );
            })}
          </>
        )}
      </section>

      <section aria-labelledby="growth-reminder-h">
        <h2 id="growth-reminder-h">{g.reminder.heading}</h2>
        <p className="muted">{g.reminder.lede}</p>
        <div className="growth-reminder">
          <div className="field">
            <label htmlFor="growth-day">{g.reminder.day}</label>
            <select id="growth-day" value={reminder.weekday} onChange={(e) => setWeekday(Number(e.target.value))}>
              {g.reminder.days.map((name, i) => <option key={name} value={i}>{name}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="growth-time">{g.reminder.time}</label>
            <input id="growth-time" type="time" value={reminder.time} onChange={(e) => setTime(e.target.value)} />
          </div>
        </div>
        <button type="button" className="btn primary" onClick={() => {
          const t = /^([01]\d|2[0-3]):[0-5]\d$/.test(reminder.time) ? reminder.time : '18:00';
          const ics = weeklyIcs({ weekday: reminder.weekday, time: t, title: g.reminder.title, description: g.reminder.description(settings.plan ?? ''), url: `${window.location.origin}/practice/growth`, now, uid: `weekly-${now.getTime()}@clinicmind-practice` });
          saveSettings(storage, { reminder: { weekday: reminder.weekday, time: t } });
          download('clinicmind-practice-weekly.ics', ics);
          record({ kind: 'reminder_downloaded' });
          setStatus({ where: 'reminder', text: g.reminder.downloaded });
        }}>{g.reminder.download}</button>
        <Status where="reminder" status={status} />
      </section>

      <p className="muted">{g.page.local}</p>
      <button type="button" className="btn" onClick={() => { clearGrowth(storage); setGoalChoice(undefined); setPlan(undefined); setVersion((v) => v + 1); setStatus({ where: 'clear', text: g.page.cleared }); }}>{g.page.clear}</button>
      <Status where="clear" status={status} />
    </div>
  );
}
