import { describe, expect, test } from 'vitest';
import type { Attempt, Decision, Reflection } from '../progress/types';
import { addDays, dayKey, weekStart } from './time';
import { isCalmModule, slugOfItem } from './calm';
import { GOALS, weeklyRhythm } from './rhythm';
import { DAILY_CAP, POINTS, growthPoints } from './points';
import { INTERVALS, REVIEW_MAX, dueCheckIns, gradeFrom, reviewStates } from './schedule';
import { BADGES, earnedBadges, type ModuleFacts } from './badges';
import { nextStep, type StepModule } from './nextStep';
import { thenAndNow } from './thenNow';
import { levelMoment } from './moment';
import { nextOccurrence, weeklyIcs } from './ics';

// Fictional practice only. Local time throughout, as the student's own calendar is.
const at = (y: number, m: number, d: number, h = 10, min = 0) => new Date(y, m - 1, d, h, min).toISOString();
const LONG = 'You sound worn out, and part of you still wants to keep trying.';
let n = 0;
const att = (itemId: string, criteria: [boolean, boolean, boolean], createdAt: string, response = LONG): Attempt =>
  ({ id: `a${n++}`, itemId, response, criteriaMet: criteria, createdAt });
const T: [boolean, boolean, boolean] = [true, true, true];
const two: [boolean, boolean, boolean] = [true, true, false];
const one: [boolean, boolean, boolean] = [true, false, false];
const none: [boolean, boolean, boolean] = [false, false, false];
const refl = (moduleSlug: string, promptId: string, createdAt: string, text = LONG): Reflection =>
  ({ id: `r${n++}`, moduleSlug, promptId, text, createdAt });
const dec = (sessionId: string, decisionId: string, createdAt = at(2026, 12, 1)): Decision =>
  ({ id: `d${n++}`, sessionId, decisionId, createdAt });

describe('time', () => {
  test('weeks start on Monday, in local time', () => {
    expect(dayKey(weekStart(new Date(2026, 11, 17, 23, 30)))).toBe('2026-12-14'); // a Thursday
    expect(dayKey(weekStart(new Date(2026, 11, 14, 0, 5)))).toBe('2026-12-14'); // Monday itself
    expect(dayKey(weekStart(new Date(2026, 11, 20, 22)))).toBe('2026-12-14'); // Sunday belongs to the week before
    expect(dayKey(addDays(new Date(2026, 11, 31), 1))).toBe('2027-01-01');
  });
});

describe('calm modules', () => {
  test('ethics and virtues modules are calm; skills modules are not', () => {
    for (const s of ['ethics', 'ethics-risk', 'ethics-care', 'virtues']) expect(isCalmModule(s)).toBe(true);
    for (const s of ['intake', 'alliance', 'eft-attunement', 'dbt-validation', 'rupture']) expect(isCalmModule(s)).toBe(false);
  });
  test('the module of an item comes from its id', () => {
    expect(slugOfItem('ethics-risk-m04')).toBe('ethics-risk');
    expect(slugOfItem('intake-e01')).toBe('intake');
    expect(slugOfItem('eft-attunement-h10')).toBe('eft-attunement');
  });
});

describe('weekly rhythm', () => {
  const now = new Date(2026, 11, 17, 12); // Thursday 17 Dec 2026; this week starts Mon 14 Dec
  const daysIn = (monday: [number, number, number], count: number) =>
    Array.from({ length: count }, (_, i) => at(monday[0], monday[1], monday[2] + i));

  test('the student chooses from three presets', () => {
    expect(GOALS).toEqual({ light: 2, steady: 3, intensive: 5 });
  });

  test('eight weeks, oldest first; sessions are days with practice, not number of answers', () => {
    const activity = [...daysIn([2026, 10, 26], 3), at(2026, 11, 26, 9), at(2026, 11, 26, 21)];
    const r = weeklyRhythm({ activity, goal: 3, paused: [], now });
    expect(r.weeks).toHaveLength(8);
    expect(r.weeks[0].start).toBe('2026-10-26');
    expect(r.weeks[7].start).toBe('2026-12-14');
    expect(r.weeks[0]).toMatchObject({ sessions: 3, state: 'met' });
    expect(r.weeks[4]).toMatchObject({ start: '2026-11-23', sessions: 1 }); // two answers on one day: one session
  });

  test('weeks before the first practice are not counted against anyone', () => {
    const r = weeklyRhythm({ activity: daysIn([2026, 12, 7], 2), goal: 2, paused: [], now });
    expect(r.weeks.slice(0, 6).every((w) => w.state === 'before')).toBe(true);
    expect(r.weeks[6].state).toBe('met');
    expect(r.counted).toBe(1);
    expect(r.met).toBe(1);
  });

  test('two rest weeks a month are given automatically; the third quiet week is just quiet', () => {
    // Practice in the first November week, then nothing until December.
    const activity = [...daysIn([2026, 11, 2], 2), ...daysIn([2026, 12, 7], 2)];
    const r = weeklyRhythm({ activity, goal: 2, paused: [], now: new Date(2026, 11, 10, 12), weeks: 6 });
    const states = Object.fromEntries(r.weeks.map((w) => [w.start, w.state]));
    expect(states['2026-11-02']).toBe('met');
    expect(states['2026-11-09']).toBe('rest');
    expect(states['2026-11-16']).toBe('rest');
    expect(states['2026-11-23']).toBe('quiet');
    expect(states['2026-11-30']).toBe('rest'); // a week belongs to the month of its Thursday (3 Dec): December's credit
    expect(r.rested).toBe(3);
  });

  test('one extra session repairs the nearest missed week before it', () => {
    // Goal 2. A missed week (0 sessions) and the next week with 3 sessions: the extra one repairs it.
    const activity = [...daysIn([2026, 11, 2], 2), ...daysIn([2026, 11, 16], 3)];
    const r = weeklyRhythm({ activity, goal: 2, paused: [], now: new Date(2026, 10, 19, 12), weeks: 3 });
    expect(r.weeks.map((w) => w.state)).toEqual(['met', 'repaired', 'met']);
    expect(r.rested).toBe(0); // the rest weeks were not needed
    expect(r.met).toBe(3);
  });

  test('a week the student paused is left out of the count', () => {
    const activity = [...daysIn([2026, 11, 30], 2)];
    const r = weeklyRhythm({ activity, goal: 2, paused: ['2026-12-07'], now, weeks: 3 });
    expect(r.weeks.map((w) => w.state)).toEqual(['met', 'paused', 'current']);
    expect(r.paused).toBe(1);
    expect(r.counted).toBe(1);
  });

  test('the current week is "in progress" until the goal is met, never missed', () => {
    const r1 = weeklyRhythm({ activity: [at(2026, 12, 15)], goal: 2, paused: [], now, weeks: 1 });
    expect(r1.weeks[0].state).toBe('current');
    expect(r1.thisWeek).toEqual({ sessions: 1, goal: 2, met: false });
    expect(r1.counted).toBe(0);
    const r2 = weeklyRhythm({ activity: [at(2026, 12, 15), at(2026, 12, 16)], goal: 2, paused: [], now, weeks: 1 });
    expect(r2.weeks[0].state).toBe('met');
    expect(r2.thisWeek.met).toBe(true);
    expect(r2.counted).toBe(1);
  });

  test('two complete weeks in a row under the goal: suggest one step lighter (not below light)', () => {
    const activity = [...daysIn([2026, 11, 23], 3), at(2026, 11, 30), at(2026, 12, 7)];
    expect(weeklyRhythm({ activity, goal: 3, paused: [], now }).suggestLower).toBe(true);
    expect(weeklyRhythm({ activity, goal: 5, paused: [], now }).suggestLower).toBe(true);
    expect(weeklyRhythm({ activity: [], goal: 2, paused: [], now }).suggestLower).toBe(false); // light is the lightest
    expect(weeklyRhythm({ activity: [at(2026, 12, 7)], goal: 3, paused: [], now }).suggestLower).toBe(false); // the week before was before they started
    expect(weeklyRhythm({ activity, goal: 3, paused: ['2026-12-07'], now }).suggestLower).toBe(false);
    const steady = [...daysIn([2026, 11, 30], 3), at(2026, 12, 7)];
    expect(weeklyRhythm({ activity: steady, goal: 3, paused: [], now }).suggestLower).toBe(false);
  });
});

describe('growth points', () => {
  test('a criterion met for the first time on an item earns a point; repeating it does not', () => {
    const p = growthPoints({ attempts: [att('intake-e01', two, at(2026, 12, 1)), att('intake-e01', two, at(2026, 12, 2))], reflections: [] });
    expect(p.total).toBe(2 * POINTS.criterion);
    expect(p.days.map((d) => d.day)).toEqual(['2026-12-01']); // the repeat day earned nothing
  });

  test('doing better than one\'s own previous attempt earns the improvement points, plus the new criterion', () => {
    const p = growthPoints({ attempts: [att('intake-e01', one, at(2026, 12, 1)), att('intake-e01', T, at(2026, 12, 3))], reflections: [] });
    const d = p.days.find((x) => x.day === '2026-12-03')!;
    expect(d).toMatchObject({ firstCriteria: 2, improved: 1, points: 2 * POINTS.criterion + POINTS.improved });
  });

  test('getting worse and then back to the old level earns nothing new except the improvement over the last attempt', () => {
    const p = growthPoints({ attempts: [att('a-e01', T, at(2026, 12, 1)), att('a-e01', one, at(2026, 12, 2)), att('a-e01', T, at(2026, 12, 3))], reflections: [] });
    expect(p.days.find((x) => x.day === '2026-12-03')).toMatchObject({ firstCriteria: 0, improved: 1 });
  });

  test('a response too short to count earns nothing, and counts as nothing to improve on', () => {
    const p = growthPoints({ attempts: [att('a-e01', T, at(2026, 12, 1), 'ok sure'), att('a-e01', T, at(2026, 12, 2))], reflections: [] });
    expect(p.days).toEqual([expect.objectContaining({ day: '2026-12-02', firstCriteria: 3, improved: 1 })]);
  });

  test('ethics and virtues modules earn no points at all', () => {
    const p = growthPoints({
      attempts: [att('ethics-e01', T, at(2026, 12, 1)), att('ethics-risk-e02', T, at(2026, 12, 1)), att('virtues-m01', T, at(2026, 12, 1))],
      reflections: [refl('ethics-risk', 'r1', at(2026, 12, 1))],
    });
    expect(p.total).toBe(0);
  });

  test('a reflection earns points once per prompt per day, if it says something', () => {
    const p = growthPoints({
      attempts: [],
      reflections: [refl('intake', 'r1', at(2026, 12, 1)), refl('intake', 'r1', at(2026, 12, 1, 15)), refl('intake', 'r2', at(2026, 12, 1)), refl('intake', 'r3', at(2026, 12, 1), 'ok')],
    });
    expect(p.total).toBe(2 * POINTS.reflection);
    expect(p.days[0].reflections).toBe(2);
  });

  test('speed earns nothing: the same answers spread over a day or a minute score the same', () => {
    const quick = Array.from({ length: 5 }, (_, i) => att(`intake-e0${i}`, two, at(2026, 12, 1, 10, i)));
    const slow = Array.from({ length: 5 }, (_, i) => att(`intake-e0${i}`, two, at(2026, 12, 1, 10 + i, 0)));
    expect(growthPoints({ attempts: quick, reflections: [] }).total).toBe(growthPoints({ attempts: slow, reflections: [] }).total);
  });

  test('a day stops adding points at the cap (about 30–40 minutes of practice), and says so', () => {
    const many = Array.from({ length: 30 }, (_, i) => att(`intake-x${String(i).padStart(2, '0')}`, T, at(2026, 12, 1, 9, i)));
    const p = growthPoints({ attempts: many, reflections: [] });
    expect(p.days[0].raw).toBe(90);
    expect(p.days[0].points).toBe(DAILY_CAP);
    expect(p.days[0].capped).toBe(true);
    expect(p.total).toBe(DAILY_CAP);
    expect(DAILY_CAP).toBeGreaterThanOrEqual(24);
    expect(DAILY_CAP).toBeLessThanOrEqual(40);
  });
});

describe('spaced check-ins', () => {
  test('the grade comes from criteria met', () => {
    expect(gradeFrom(0, false)).toBe('again');
    expect(gradeFrom(1, false)).toBe('again');
    expect(gradeFrom(2, false)).toBe('hard');
    expect(gradeFrom(3, false)).toBe('good');
    expect(gradeFrom(3, true)).toBe('easy');
    expect(gradeFrom(2, true)).toBe('hard');
    expect(INTERVALS).toEqual([1, 3, 7, 14, 30]);
  });

  test('intervals grow with good answers and start over after a hard one', () => {
    const s1 = reviewStates([att('alliance-e01', two, at(2026, 12, 1))], []).get('alliance-e01')!;
    expect(s1).toMatchObject({ grade: 'hard', due: '2026-12-02' });
    const s2 = reviewStates([att('alliance-e01', T, at(2026, 12, 1))], []).get('alliance-e01')!;
    expect(s2).toMatchObject({ grade: 'easy', due: '2026-12-04' }); // easy skips the first step: 3 days
    const s3 = reviewStates([att('alliance-e01', two, at(2026, 12, 1))], [{ itemId: 'alliance-e01', at: at(2026, 12, 2), met: 3 }]).get('alliance-e01')!;
    expect(s3).toMatchObject({ grade: 'good', due: '2026-12-05' }); // hard (1 day) then good: 3 days
    const s4 = reviewStates([att('alliance-e01', T, at(2026, 12, 1))], [{ itemId: 'alliance-e01', at: at(2026, 12, 8), met: 1 }]).get('alliance-e01')!;
    expect(s4).toMatchObject({ grade: 'again', due: '2026-12-09' });
    const long = reviewStates([att('x-e01', T, at(2026, 1, 1))], [1, 2, 3, 4].map((k) => ({ itemId: 'x-e01', at: at(2026, 2, k), met: 3 }))).get('x-e01')!;
    expect(long.step).toBe(INTERVALS.length - 1); // stays at 30 days
  });

  test('at most five, the most overdue first, skills interleaved, nothing not yet due', () => {
    const now = new Date(2026, 11, 20, 12);
    const attempts = [
      att('intake-e01', two, at(2026, 12, 1)), att('intake-e02', two, at(2026, 12, 2)), att('intake-e03', two, at(2026, 12, 3)),
      att('alliance-e01', two, at(2026, 12, 4)), att('alliance-e02', two, at(2026, 12, 5)), att('alliance-e03', two, at(2026, 12, 6)),
      att('rupture-e01', T, at(2026, 12, 19)), // easy, due in 7 days: not yet
    ];
    const skill: Record<string, string> = {};
    for (const a of attempts) skill[a.itemId] = a.itemId.startsWith('intake') ? 'open-question' : a.itemId.startsWith('alliance') ? 'validation' : 'immediacy';
    const picked = dueCheckIns({ candidates: attempts.map((a) => ({ itemId: a.itemId, skill: skill[a.itemId] })), states: reviewStates(attempts, []), now });
    expect(picked).toHaveLength(REVIEW_MAX);
    expect(REVIEW_MAX).toBe(5);
    expect(picked).not.toContain('rupture-e01');
    expect(picked[0]).toBe('intake-e01');
    for (let i = 1; i < picked.length; i++) expect(skill[picked[i]]).not.toBe(skill[picked[i - 1]]);
  });

  test('an item never practised is never due', () => {
    expect(dueCheckIns({ candidates: [{ itemId: 'intake-e09', skill: 's' }], states: reviewStates([], []), now: new Date() })).toEqual([]);
  });
});

const facts = (slug: string, sessions: { id: string; decisions: string[] }[] = []): ModuleFacts => {
  const drills = (['easy', 'medium', 'hard'] as const).flatMap((level) =>
    Array.from({ length: 10 }, (_, i) => ({ id: `${slug}-${level[0]}${String(i + 1).padStart(2, '0')}`, level, skill: i % 2 ? 'second' : 'first', criteria: ['c1', 'c2', 'c3'] as [string, string, string] })));
  return {
    slug, drills,
    sessions: sessions.map((s) => ({ id: s.id, title: s.id, notes: { goals: 'g', alliance: 'a', formulation_update: 'f' }, turns: s.decisions.map((d) => ({ id: d, type: 'free' as const, prompt: 'p', actual: 'a', rationale: 'r' })) })),
  };
};
const passLevel = (slug: string, level: 'e' | 'm' | 'h', count = 8, criteria = T, day = 1) =>
  Array.from({ length: count }, (_, i) => att(`${slug}-${level}${String(i + 1).padStart(2, '0')}`, criteria, at(2026, 12, day, 9, i)));

describe('badges', () => {
  test('about a dozen, all named for competencies; none for streaks or volume', () => {
    expect(BADGES.length).toBeGreaterThanOrEqual(10);
    expect(BADGES.length).toBeLessThanOrEqual(15);
    for (const b of BADGES) expect(b).not.toMatch(/streak|count|volume|hundred|days/);
  });

  test('earned from what the student actually did', () => {
    const modules = [facts('intake'), facts('alliance'), facts('formulation', [{ id: 's1', decisions: ['d1'] }]), facts('planning', [{ id: 's2', decisions: ['d2'] }]), facts('ethics-risk', [{ id: 's3', decisions: ['d3', 'd4'] }])];
    expect(earnedBadges({ attempts: [], decisions: [], reflections: [], modules })).toEqual([]);
    const got = earnedBadges({
      attempts: passLevel('intake', 'e'),
      decisions: [dec('s1', 'd1'), dec('s2', 'd2'), dec('s3', 'd3')],
      reflections: [],
      modules,
    });
    expect(got).toContain('listening-first');
    expect(got).toContain('formulation-plan');
    expect(got).not.toContain('risk-foundations'); // one decision of the risk walkthrough is still open
  });

  test('a level held with only one criterion per answer is not passed, so no badge', () => {
    expect(earnedBadges({ attempts: passLevel('intake', 'e', 10, one), decisions: [], reflections: [], modules: [facts('intake')] })).not.toContain('listening-first');
  });

  test('"revised until stronger" needs three different items that improved', () => {
    const improved = (id: string) => [att(id, one, at(2026, 12, 1)), att(id, T, at(2026, 12, 2))];
    expect(earnedBadges({ attempts: [...improved('intake-e01'), ...improved('intake-e02')], decisions: [], reflections: [], modules: [] })).not.toContain('revised-stronger');
    expect(earnedBadges({ attempts: [...improved('intake-e01'), ...improved('intake-e02'), ...improved('alliance-m01')], decisions: [], reflections: [], modules: [] })).toContain('revised-stronger');
  });

  test('looking back: reflections in three different modules', () => {
    const r = ['intake', 'alliance', 'ethics'].map((m) => refl(m, 'p1', at(2026, 12, 1)));
    expect(earnedBadges({ attempts: [], decisions: [], reflections: r, modules: [] })).toContain('looked-back');
    expect(earnedBadges({ attempts: [], decisions: [], reflections: r.slice(0, 2), modules: [] })).not.toContain('looked-back');
  });
});

describe('next step', () => {
  const mod = (slug: string, stage = 'foundations', sessions = [{ id: `${slug}-s1`, decisions: [`${slug}-d1`] }]): StepModule =>
    ({ stage, title: slug.toUpperCase(), ...facts(slug, sessions) });
  const modules = [mod('ethics'), mod('intake'), mod('alliance')];

  test('first, the walkthrough of the first skills module (ethics stays open but is not pushed first)', () => {
    expect(nextStep({ modules, attempts: [], decisions: [] })).toMatchObject({ kind: 'walkthrough', slug: 'intake', sessionId: 'intake-s1' });
  });

  test('then the first level not yet held, with how many are left and a criterion to aim for', () => {
    const attempts = [...passLevel('intake', 'e', 5), att('intake-e06', one, at(2026, 12, 2))];
    const step = nextStep({ modules, attempts, decisions: [dec('intake-s1', 'intake-d1')] });
    expect(step).toMatchObject({ kind: 'level', slug: 'intake', level: 'easy', left: 3, criterion: 'c2' });
  });

  test('carry on where the student last practised, if that work is unfinished', () => {
    const decisions = [dec('intake-s1', 'intake-d1'), dec('alliance-s1', 'alliance-d1')];
    const attempts = [att('alliance-m03', one, at(2026, 12, 5))];
    expect(nextStep({ modules, attempts, decisions })).toMatchObject({ kind: 'level', slug: 'alliance', level: 'easy' });
  });

  test('when the skills path is all done, a calm module whose walkthrough is still open; then nothing', () => {
    const decisions = ['intake', 'alliance'].map((m) => dec(`${m}-s1`, `${m}-d1`));
    const attempts = ['intake', 'alliance'].flatMap((m) => (['e', 'm', 'h'] as const).flatMap((l) => passLevel(m, l)));
    expect(nextStep({ modules, attempts, decisions })).toMatchObject({ kind: 'calm', slug: 'ethics' });
    expect(nextStep({ modules, attempts, decisions: [...decisions, dec('ethics-s1', 'ethics-d1')] })).toEqual({ kind: 'done' });
  });
});

describe('then and now', () => {
  test('first and latest answer to the same item, the biggest change first', () => {
    const attempts = [
      att('intake-e01', one, at(2026, 11, 1), 'What brings you here today, can you tell me?'),
      att('intake-e01', two, at(2026, 11, 20), 'Something brought you in today. Where would you like to start?'),
      att('alliance-e02', none, at(2026, 11, 2), 'Have you tried talking to your mother about it?'),
      att('alliance-e02', T, at(2026, 12, 10), 'It sounds lonely, carrying that between the two of them.'),
      att('rupture-e03', T, at(2026, 12, 1)),
    ];
    const pairs = thenAndNow(attempts);
    expect(pairs.map((p) => p.itemId)).toEqual(['alliance-e02', 'intake-e01']);
    expect(pairs[0].first.response).toContain('mother');
    expect(pairs[0].latest.response).toContain('lonely');
    expect(pairs[0].gain).toBe(3);
  });
  test('identical text is not a pair; a module filter and a limit apply', () => {
    const attempts = [att('intake-e01', one, at(2026, 11, 1), LONG), att('intake-e01', T, at(2026, 11, 2), LONG),
      att('intake-e02', one, at(2026, 11, 1), 'a first try at it, long enough'), att('intake-e02', T, at(2026, 11, 3)),
      att('alliance-e01', one, at(2026, 11, 1), 'a first try at it, long enough'), att('alliance-e01', T, at(2026, 11, 3))];
    expect(thenAndNow(attempts).map((p) => p.itemId)).toEqual(['alliance-e01', 'intake-e02']);
    expect(thenAndNow(attempts, { slug: 'intake' }).map((p) => p.itemId)).toEqual(['intake-e02']);
    expect(thenAndNow(attempts, { limit: 1 })).toHaveLength(1);
  });
});

describe('completion moment', () => {
  const drills = facts('alliance').drills.map((d) => ({ ...d, criteria: [`${d.skill} one`, `${d.skill} two`, `${d.skill} three`] as [string, string, string] }));
  test('a skills module: the student\'s own best answer and what they did most consistently', () => {
    const attempts = [
      ...passLevel('alliance', 'e', 7, two),
      att('alliance-e08', T, at(2026, 12, 2), 'It makes sense you are tired. You have been holding all of it on your own.'),
      att('alliance-e09', T, at(2026, 12, 2), 'Short but whole and kind enough to count.'),
    ];
    const m = levelMoment({ slug: 'alliance', level: 'easy', drills, attempts });
    expect(m.calm).toBe(false);
    if (m.calm) return;
    expect(m.best?.response).toContain('holding all of it');
    expect(m.topCriterion).toBe('first one');
  });
  test('a calm module says no more than that it is calm', () => {
    const m = levelMoment({ slug: 'ethics-risk', level: 'easy', drills: drills.map((d) => ({ ...d, id: d.id.replace('alliance', 'ethics-risk') })), attempts: passLevel('ethics-risk', 'e') });
    expect(m).toEqual({ calm: true });
  });
});

describe('weekly reminder (.ics)', () => {
  test('the next occurrence of a weekday and time', () => {
    const thu = new Date(2026, 11, 17, 12); // Thursday noon
    expect(dayKey(nextOccurrence(1, '18:30', thu))).toBe('2026-12-22'); // Tuesday next week
    expect(nextOccurrence(3, '18:30', thu).getHours()).toBe(18);
    expect(dayKey(nextOccurrence(3, '18:30', thu))).toBe('2026-12-17'); // later today
    expect(dayKey(nextOccurrence(3, '09:00', thu))).toBe('2026-12-24'); // already past today
  });

  test('a valid weekly calendar file with a weekly rule, local time and CRLF lines', () => {
    const ics = weeklyIcs({ weekday: 1, time: '18:30', title: 'Practice: one client, after class', description: 'If-then: after my Tuesday class, I do one client in the library; then rest.', url: 'https://practice.example/practice/growth', now: new Date(2026, 11, 17, 12), uid: 'growth-1@clinicmind' });
    const lines = ics.split('\r\n');
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain('VERSION:2.0');
    expect(lines).toContain('BEGIN:VEVENT');
    expect(lines).toContain('RRULE:FREQ=WEEKLY;BYDAY=TU');
    expect(lines).toContain('DTSTART:20261222T183000');
    expect(lines).toContain('DURATION:PT30M');
    expect(lines).toContain('UID:growth-1@clinicmind');
    expect(lines.some((l) => /^DTSTAMP:\d{8}T\d{6}Z$/.test(l))).toBe(true);
    expect(lines).toContain('SUMMARY:Practice: one client\\, after class');
    expect(ics.replace(/\r\n /g, '')).toContain('library\\; then rest.');
    expect(lines.at(-2)).toBe('END:VCALENDAR');
    expect(ics.endsWith('\r\n')).toBe(true);
    expect(ics).not.toMatch(/[^\r]\n/);
  });

  test('long lines fold at 75 octets without splitting a Chinese character', () => {
    const desc = '星期二下課後，我在圖書館做一個個案。'.repeat(6);
    const ics = weeklyIcs({ weekday: 0, time: '07:05', title: '練習', description: desc, now: new Date(2026, 11, 17), uid: 'u@x' });
    for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    const unfolded = ics.replace(/\r\n /g, '');
    expect(unfolded).toContain(`DESCRIPTION:${desc}`);
    expect(unfolded).toContain('BYDAY=MO');
    expect(unfolded).toContain('T070500');
  });
});
