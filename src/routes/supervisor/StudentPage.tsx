import { Fragment, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAiAvailable } from '../../ai/AiContext';
import { loadModels, loadModule } from '../../content/client';
import { LEVELS, type Drill, type Level, type Model, type ModuleBundle, type StageIndex } from '../../content/schema';
import { useLocale, useT } from '../../i18n';
import { decisionContent } from '../../feedback/decisionContent';
import { itemMet, levelPassed, unlockedLevels, walkthroughDone } from '../../progress/rules';
import { loadCourse, type Course, type StudentDetail } from '../../supervisor/api';
import { directionOf, type AiDisagreement, type AiEvaluation } from '../../supervisor/aiSummary';
import { flagAttempts, type Flag } from '../../supervisor/flags';
import { useSupervisorApi } from '../../supervisor/SupervisorContext';
import { FeedbackForm } from '../../feedback/FeedbackForm';
import { useFeedbackEnabled } from '../../feedback/FeedbackContext';
import { canRelease, type DecisionFeedbackRow, type FeedbackRow } from '../../feedback/model';
import { SCORE_LABELS_REVIEWED } from '../../feedback/scoreLabels';
import { isMissingTable } from '../../progress/storeError';

const Heading = ({ level, children }: { level: 3 | 4; children: ReactNode }) => (level === 3 ? <h3>{children}</h3> : <h4>{children}</h4>);
const day = (iso: string) => iso.slice(0, 10);

/** This student's scores and comments on practice responses and on walkthrough answers, each keyed by the id of what it is about. */
async function readFeedback(api: ReturnType<typeof useSupervisorApi>, detail: StudentDetail) {
  const mine = new Set(detail.attempts.map((a) => a.id));
  const mineDecisions = new Set(detail.decisions.map((d) => d.id));
  const [attemptRows, decisionRows] = await Promise.all([api.listFeedback(), api.listDecisionFeedback()]);
  return {
    rows: new Map(attemptRows.filter((r) => mine.has(r.attemptId)).map((r) => [r.attemptId, r])),
    decisionRows: new Map(decisionRows.filter((r) => mineDecisions.has(r.decisionRowId)).map((r) => [r.decisionRowId, r])),
  };
}

/**
 * One walkthrough answer in words a supervisor can score: what the client said, the question, what the student chose or wrote,
 * and (for a choice) whether it was the best-fit option. The code stays as small text, for matching with the CSV.
 */
function WalkthroughAnswer({ d, bundle }: { d: StudentDetail['decisions'][number]; bundle: ModuleBundle | undefined }) {
  const s = useT();
  const t = s.feedback.supervisor;
  const c = decisionContent(bundle, d.sessionId, d.decisionId, d.optionId);
  const code = <small className="muted">{d.sessionId} · {d.decisionId}{d.optionId ? ` · ${s.supervisor.optionLabel(d.optionId)}` : ''}</small>;
  if (!c.found) {
    return (
      <>
        <p className="muted">{code}</p>
        <p className="muted">{t.decisionNotFound}</p>
        {d.optionId && <p>{t.decisionNotFoundChose(d.optionId)}</p>}
        {d.response && <blockquote>{d.response}</blockquote>}
      </>
    );
  }
  return (
    <>
      <p className="muted">{code}</p>
      {c.clientSaid && <p><strong>{t.decisionClientSaid}:</strong> {c.clientSaid}</p>}
      <p><strong>{t.decisionQuestion}:</strong> {c.prompt}</p>
      {c.type === 'choice' && (
        c.chosen ? (
          <p>
            <strong>{t.decisionChose}:</strong> {c.chosen.text}{' '}
            <small className="muted">({c.chosen.fit === 'strong' ? t.fitStrong : t.fitOther})</small>
          </p>
        ) : d.optionId ? <p>{t.decisionNotFoundChose(d.optionId)}</p> : null
      )}
      {d.response && <><p><strong>{t.decisionWrote}:</strong></p><blockquote>{d.response}</blockquote></>}
    </>
  );
}

/** What the AI said about this student's responses. 'error': the read failed, which must not break the page. */
type StudentAi = { evals: AiEvaluation[]; diffs: AiDisagreement[] } | 'error' | null;
/** The walkthrough content (in the language on screen, else English) of the modules this student has answered, by session id. */
type Loaded = { detail: StudentDetail; course: Course; models: Record<string, Model>[]; modelsMissing: boolean; ai: StudentAi; sessions: Map<string, ModuleBundle> };
/** This student's scores and comments, keyed by response id. 'missing': migration 0009 is not applied. */
type FbState = { status: 'off' } | { status: 'ready'; rows: Map<string, FeedbackRow>; decisionRows: Map<string, DecisionFeedbackRow> } | { status: 'missing' } | { status: 'error' };
type State = { status: 'loading' } | { status: 'error' } | { status: 'missing' } | ({ status: 'ready' } & Loaded);

export function StudentPage() {
  const s = useT();
  const t = s.supervisor;
  const { id = '' } = useParams();
  const api = useSupervisorApi();
  const aiAvailable = useAiAvailable();
  const { locale } = useLocale();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [grantError, setGrantError] = useState(false);
  const feedbackOn = useFeedbackEnabled();
  const [fb, setFb] = useState<FbState>({ status: 'off' });
  const [confirmAll, setConfirmAll] = useState(false);
  const [bulk, setBulk] = useState<null | { practice: number; walkthrough: number; skipped: number } | 'error'>(null);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    (async () => {
      const [detail, course] = await Promise.all([api.getStudent(id), loadCourse()]);
      if (!detail) { if (live) setState({ status: 'missing' }); return; }
      // Example responses are needed only to spot copied answers, and only for modules this student has used.
      const used = new Set(detail.attempts.map((a) => a.itemId.replace(/-[emh]\d+$/, '')));
      let modelsMissing = false;
      const modelsEn: Record<string, Model> = {};
      const modelsZh: Record<string, Model> = {};
      const modelsHans: Record<string, Model> = {};
      await Promise.all([...used].filter((slug) => course.bundles[slug]).flatMap((slug) => [
        // English is the reference: failing to load it means copies could go unnoticed.
        loadModels(slug, 'en', course.stageOf[slug]).then((m) => { Object.assign(modelsEn, m); }, () => { modelsMissing = true; }),
        // A Chinese module may simply not exist (or not be reviewed) yet; that is not an error.
        loadModels(slug, 'zh-Hant', course.stageOf[slug]).then((m) => { Object.assign(modelsZh, m); }, () => {}),
        // Simplified Chinese answers are compared with the Simplified examples, when that language is built.
        loadModels(slug, 'zh-Hans', course.stageOf[slug]).then((m) => { Object.assign(modelsHans, m); }, () => {}),
      ]));
      const models = [modelsEn, modelsZh, modelsHans];
      // The questions behind the walkthrough answers, so the supervisor can read what was asked. A module that will not load
      // leaves its answers showing the code and a note.
      const sessions = new Map<string, ModuleBundle>();
      const answered = new Set(detail.decisions.map((d) => d.sessionId));
      await Promise.all([...answered].map(async (sessionId) => {
        const slug = Object.keys(course.bundles).find((k) => course.bundles[k]!.sessions.some((x) => x.id === sessionId));
        if (!slug) return;
        const stage = course.stageOf[slug];
        const bundle = await loadModule(slug, locale, stage).catch(() => loadModule(slug, 'en', stage)).catch(() => null);
        if (bundle) sessions.set(sessionId, bundle);
      }));
      // AI marks: only when the build has the feature and this student's cohort has its switch on.
      // A failure here is shown as a note; it does not stop the rest of the page.
      let ai: StudentAi = null;
      if (aiAvailable) {
        try {
          const cohort = (await api.listCohorts()).find((c) => c.id === detail.cohortId);
          if (cohort?.aiEnabled) {
            const [evals, diffs] = await Promise.all([api.listAiEvaluations(), api.listAiDisagreements()]);
            ai = { evals: evals.filter((e) => e.userId === id), diffs: diffs.filter((d) => d.userId === id) };
          }
        } catch {
          ai = 'error';
        }
      }
      // Scores and comments: only when the switch is on. A failure here is shown as a note; the responses still show.
      let fbNext: FbState = { status: 'off' };
      if (feedbackOn) {
        try {
          fbNext = { status: 'ready', ...(await readFeedback(api, detail)) };
        } catch (e) {
          fbNext = { status: isMissingTable(e) ? 'missing' : 'error' };
        }
      }
      if (live) { setFb(fbNext); setState({ status: 'ready', detail, course, models, modelsMissing, ai, sessions }); }
    })().catch(() => live && setState({ status: 'error' }));
    return () => { live = false; };
  }, [api, id, tick, aiAvailable, feedbackOn, locale]);

  const loaded = state.status === 'ready' ? state : null;
  const flagsByAttempt = useMemo(() => {
    const m = new Map<string, Flag[]>();
    if (!loaded) return m;
    for (const f of flagAttempts(loaded.detail.attempts, loaded.models)) m.set(f.attemptId, [...(m.get(f.attemptId) ?? []), f]);
    return m;
  }, [loaded]);

  if (state.status === 'loading') return <p>{s.common.loading}</p>;
  const back = <p><Link to="/supervisor">{t.backToCohort}</Link></p>;
  if (state.status === 'missing') return <div><p>{t.studentNotFound}</p>{back}</div>;
  if (state.status === 'error') {
    return (
      <div>
        <p role="alert" className="error">{t.studentLoadError}</p>
        <button type="button" className="btn" onClick={() => { setState({ status: 'loading' }); reload(); }}>{s.common.retry}</button>
        {back}
      </div>
    );
  }

  const { detail, course, modelsMissing, ai, sessions } = state;
  const ta = s.aiFeedback.supervisor;
  const drillOf = new Map<string, Drill>();
  for (const b of Object.values(course.bundles)) for (const d of b.drills) drillOf.set(d.id, d);

  async function grant(moduleSlug: string, level: Level) {
    setBusy(true);
    setGrantError(false);
    try {
      await api.grantUnlock(detail.id, moduleSlug, level);
      reload();
    } catch {
      setGrantError(true);
    } finally {
      setBusy(false);
    }
  }

  const tf = s.feedback.supervisor;
  const fbRows = fb.status === 'ready' ? fb.rows : null;
  const fbDecisionRows = fb.status === 'ready' ? fb.decisionRows : null;
  async function saveFeedback(attemptId: string, input: { score: FeedbackRow['score']; comment: string }, release: boolean) {
    const saved = await api.saveFeedback(attemptId, input, release, fbRows?.get(attemptId) ?? null);
    setFb((cur) => (cur.status === 'ready' ? { ...cur, rows: new Map(cur.rows).set(attemptId, saved) } : cur));
  }
  async function saveDecisionFeedback(decisionRowId: string, input: { score: FeedbackRow['score']; comment: string }, release: boolean) {
    const saved = await api.saveDecisionFeedback(decisionRowId, input, release, fbDecisionRows?.get(decisionRowId) ?? null);
    setFb((cur) => (cur.status === 'ready' ? { ...cur, decisionRows: new Map(cur.decisionRows).set(decisionRowId, saved) } : cur));
  }
  const drafts = fbRows ? [...fbRows.values()].filter((r) => r.status === 'draft') : [];
  const decisionDrafts = fbDecisionRows ? [...fbDecisionRows.values()].filter((r) => r.status === 'draft') : [];
  const readyOf = (rows: { score: FeedbackRow['score']; comment: string }[]) => rows.filter((r) => canRelease(r.score, r.comment)).length;
  async function releaseAll() {
    if (!fbRows) return;
    setConfirmAll(false);
    setBusy(true);
    setBulk(null);
    try {
      const practice = await api.releaseDrafts(drafts);
      const walkthrough = await api.releaseDecisionDrafts(decisionDrafts);
      setBulk({ practice: practice.released, walkthrough: walkthrough.released, skipped: practice.skipped + walkthrough.skipped });
      setFb({ status: 'ready', ...(await readFeedback(api, detail)) });
    } catch {
      setBulk('error');
      // Part of it may have been released: show what is true now.
      setFb({ status: 'ready', ...(await readFeedback(api, detail).catch(() => ({ rows: fbRows, decisionRows: fbDecisionRows }) as { rows: Map<string, FeedbackRow>; decisionRows: Map<string, DecisionFeedbackRow> })) });
    } finally {
      setBusy(false);
    }
  }

  const grouped = course.stages.length > 1;
  const moduleCard = (m: StageIndex['modules'][number], level: 3 | 4) => {
    const b = course.bundles[m.slug];
    if (!b) return null;
    const handLevels = detail.grants.filter((g) => g.moduleSlug === m.slug).map((g) => g.level);
    const earned = unlockedLevels(detail.attempts, b.drills);
    const open = unlockedLevels(detail.attempts, b.drills, handLevels);
    return (
      <div key={m.slug} className="card">
        <Heading level={level}>{m.title}{!m.reviewed && <>{' '}<span className="badge">{s.stage.unreviewed}</span></>}</Heading>
        <p>{walkthroughDone(detail.decisions, b.sessions) ? t.walkthroughDone : t.walkthroughNotDone}</p>
        <ul>
          {LEVELS.map((lv) => {
            const inLevel = b.drills.filter((d) => d.level === lv);
            const met = inLevel.filter((d) => itemMet(detail.attempts, d.id)).length;
            return (
              <li key={lv}>
                {s.levels[lv]}: {s.module.met(met, inLevel.length)}
                {levelPassed(detail.attempts, b.drills, lv) && <>{' '}<span className="badge">{s.module.passed}</span></>}
                {open.includes(lv) && !earned.includes(lv) && <> <span className="muted">{t.grantedByHand(s.levels[lv], m.title)}</span></>}
                {!open.includes(lv) && m.reviewed && (
                  <>{' '}
                    <button type="button" className="btn" disabled={busy} onClick={() => void grant(m.slug, lv)}>
                      {t.unlockButton(s.levels[lv], m.title)}
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  const newest = [...detail.attempts].reverse(); // stored oldest → newest
  return (
    <div>
      <h1>{detail.displayName}</h1>
      <p className="muted">{detail.lastActiveAt ? t.lastActive(day(detail.lastActiveAt)) : t.neverActive}</p>
      {back}

      <section aria-labelledby="progress-h">
        <h2 id="progress-h">{t.progressHeading}</h2>
        {grantError && <p role="alert" className="error">{t.grantError}</p>}
        {course.stages.map((st) => {
          const cards = st.index.modules.map((m) => moduleCard(m, grouped ? 4 : 3));
          if (!grouped) return <Fragment key={st.stage}>{cards}</Fragment>;
          return (
            <div key={st.stage} role="group" aria-labelledby={`stage-h-${st.stage}`} className="stage-group">
              <h3 id={`stage-h-${st.stage}`}>{st.title}</h3>
              {cards}
            </div>
          );
        })}
      </section>

      <section aria-labelledby="attempts-h">
        <h2 id="attempts-h">{t.attemptsHeading}</h2>
        <p className="muted">{t.flagsNote}</p>
        {modelsMissing && <p role="status" className="notice">{t.modelsMissing}</p>}
        {ai === 'error' && <p role="alert" className="error">{ta.loadError}</p>}
        {fb.status === 'missing' && <p role="status" className="notice">{tf.needsMigration}</p>}
        {fb.status === 'error' && <p role="alert" className="error">{tf.loadError}</p>}
        {fbRows && (newest.length > 0 || detail.decisions.length > 0) && (
          <div className="fb-bulk">
            {!SCORE_LABELS_REVIEWED && <p className="muted">{tf.scoreWordsDraft}</p>}
            {confirmAll ? (
              <div role="group" aria-label={tf.releaseAll(drafts.length + decisionDrafts.length)}>
                <p>{tf.releaseAllConfirm(readyOf(drafts), readyOf(decisionDrafts), detail.displayName)}</p>
                <button type="button" className="btn primary" disabled={busy} onClick={() => void releaseAll()}>{tf.releaseAllYes}</button>{' '}
                <button type="button" className="btn" onClick={() => setConfirmAll(false)}>{tf.cancel}</button>
              </div>
            ) : (
              <button type="button" className="btn" disabled={busy || drafts.length + decisionDrafts.length === 0} onClick={() => { setBulk(null); setConfirmAll(true); }}>
                {drafts.length + decisionDrafts.length === 0 ? tf.releaseAllNone : tf.releaseAll(drafts.length + decisionDrafts.length)}
              </button>
            )}
            {bulk === 'error' && <p role="alert" className="error">{tf.saveError}</p>}
            {bulk && bulk !== 'error' && <p role="status"><span>{tf.releasedAll(bulk.practice, bulk.walkthrough)}</span>{bulk.skipped > 0 && <>{' '}<span>{tf.skippedEmpty(bulk.skipped)}</span></>}</p>}
          </div>
        )}
        {newest.length === 0 ? (
          <p>{t.noAttempts}</p>
        ) : (
          <ul aria-labelledby="attempts-h" className="attempt-list">
            {newest.map((a) => {
              const drill = drillOf.get(a.itemId);
              const flags = flagsByAttempt.get(a.id) ?? [];
              return (
                <li key={a.id}>
                  <p className="muted">
                    <strong>{a.itemId}</strong> · <time dateTime={a.createdAt}>{day(a.createdAt)}</time>
                    {!drill && <> · {t.unknownItem}</>}
                  </p>
                  <blockquote>{a.response}</blockquote>
                  {fbRows && <p className="muted">{tf.selfCheck}</p>}
                  <ul>
                    {a.criteriaMet.map((met, i) => (
                      <li key={i}>
                        <span>{drill ? drill.criteria[i] : t.criterionN(i + 1)}</span>{' '}
                        <span className="badge">{met ? t.criterionMet : t.criterionNotMet}</span>
                      </li>
                    ))}
                  </ul>
                  {flags.map((f) => (
                    <p key={f.reason}><span className="badge flag">{t.flagPrefix} {t.flags[f.reason]}</span></p>
                  ))}
                  {ai && ai !== 'error' && <AiMarks attemptId={a.id} ai={ai} criteria={drill?.criteria} />}
                  {fbRows && <FeedbackForm key={a.id} targetId={a.id} row={fbRows.get(a.id) ?? null} onSave={(input, release) => saveFeedback(a.id, input, release)} />}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="decisions-h">
        <h2 id="decisions-h">{t.decisionsHeading}</h2>
        {fbDecisionRows && detail.decisions.length > 0 && <p className="muted">{tf.decisionsNote}</p>}
        <ul aria-labelledby="decisions-h" className="decision-list">
          {detail.decisions.map((d) => (
            <li key={d.id}>
              <WalkthroughAnswer d={d} bundle={sessions.get(d.sessionId)} />
              {fbDecisionRows && <FeedbackForm key={d.id} targetId={d.id} row={fbDecisionRows.get(d.id) ?? null} onSave={(input, release) => saveDecisionFeedback(d.id, input, release)} />}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="reflections-h">
        <h2 id="reflections-h">{t.reflectionsHeading}</h2>
        <ul>
          {detail.reflections.map((r) => (
            <li key={r.id}>
              <span className="muted">{r.moduleSlug} · {r.promptId} · {day(r.createdAt)}</span>
              <blockquote>{r.text}</blockquote>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** The AI's check of one response, in the supervisor's words. Differences are split by direction. Nothing if it was not checked. */
function AiMarks({ attemptId, ai, criteria }: { attemptId: string; ai: { evals: AiEvaluation[]; diffs: AiDisagreement[] }; criteria?: string[] }) {
  const s = useT();
  const t = s.aiFeedback.supervisor;
  const evaluation = ai.evals.find((e) => e.attemptId === attemptId);
  if (!evaluation) return null;
  if (evaluation.concern === 'risk-content') return <p><span className="badge risk">{t.riskFlag}</span></p>;
  if (evaluation.concern === 'off-task') return <p><span className="badge">{t.offTaskFlag}</span></p>;
  const diffs = ai.diffs.filter((d) => d.attemptId === attemptId);
  if (diffs.length === 0) return <p className="muted">{t.agreeFlag}</p>;
  return (
    <ul className="plain ai-supervisor" aria-label={t.attemptHeading}>
      {diffs.map((d) => {
        const label = criteria?.[d.criterion - 1] ?? s.supervisor.criterionN(d.criterion);
        return <li key={d.criterion}><span className="badge">{directionOf(d) === 'self-only' ? t.selfOnly(label) : t.aiOnly(label)}</span></li>;
      })}
    </ul>
  );
}
