import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DecisionPointView } from '../components/DecisionPointView';
import { loadModule } from '../content/client';
import { isDecision, type ModuleBundle } from '../content/schema';
import { useT } from '../i18n';
import type { Decision, NewDecision } from '../progress/types';
import { modulePath, useStageParam } from '../stages';
import { useStore } from '../StoreContext';
import { FallbackNotice, useGateOptional } from './ModuleGate';
import { NotFound } from './NotFound';
import { FeedbackCard } from '../feedback/FeedbackCard';
import { useReleasedDecisionFeedback, useStudentFeedbackApi } from '../feedback/FeedbackContext';

export function WalkthroughPage() {
  const s = useT();
  const t = s.walkthrough;
  const { slug = '', sessionId = '' } = useParams();
  const stage = useStageParam();
  const store = useStore();
  const contentLocale = useGateOptional()?.contentLocale ?? 'en';
  const [bundle, setBundle] = useState<ModuleBundle | null>(null);
  const [decisions, setDecisions] = useState<Decision[] | null>(null);
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  // "Walk through it again": answers that were already saved when the learner pressed it are set aside for this run.
  // They are never deleted; they stay in the record (and still count for unlocking).
  const [earlier, setEarlier] = useState<ReadonlySet<string>>(new Set());
  // Feedback the supervisor released on these answers. `null` api (switch off, guest, local mode): nothing is requested.
  const released = useReleasedDecisionFeedback(useStudentFeedbackApi());
  const feedbackOf = (answerId: string | undefined) =>
    answerId && released.status === 'ready' ? released.rows.find((r) => r.decisionRowId === answerId) : undefined;
  const topRef = useRef<HTMLHeadingElement>(null);
  const restarted = useRef(false);
  useEffect(() => { if (restarted.current) { restarted.current = false; topRef.current?.focus(); } });

  useEffect(() => {
    let live = true;
    setError(false);
    Promise.all([loadModule(slug, contentLocale, stage), store.listDecisions(sessionId)])
      .then(([b, d]) => {
        if (!live) return;
        setBundle(b);
        setDecisions(d);
      })
      .catch(() => live && setError(true));
    return () => { live = false; };
  }, [stage, slug, sessionId, store, reload, contentLocale]);

  const answer = useCallback(
    async (d: NewDecision) => {
      await store.saveDecision(d);
      setDecisions(await store.listDecisions(sessionId));
    },
    [store, sessionId],
  );

  if (error) {
    return (
      <div>
        <p role="alert" className="error">{t.loadError}</p>
        <button type="button" className="btn" onClick={() => setReload((n) => n + 1)}>{s.common.retry}</button>
      </div>
    );
  }
  if (!bundle || !decisions) return <p>{s.common.loading}</p>;

  const session = bundle.sessions.find((s) => s.id === sessionId);
  if (!session) return <NotFound />;

  // The newest answer for a decision point wins (a session that was walked through twice shows the second time).
  const answerOf = (id: string) => decisions.reduce<Decision | undefined>(
    (best, d) => (d.sessionId === session.id && d.decisionId === id && !earlier.has(d.id) && (!best || d.createdAt >= best.createdAt) ? d : best),
    undefined,
  );
  // Show turns up to and including the first unanswered decision point; nothing after it is rendered.
  const firstOpen = session.turns.findIndex((x) => isDecision(x) && !answerOf(x.id));
  const visible = firstOpen === -1 ? session.turns : session.turns.slice(0, firstOpen + 1);
  const finished = firstOpen === -1;

  return (
    <div>
      <h1 ref={topRef} tabIndex={-1}>{t.heading(session.title)}</h1>
      <FallbackNotice />
      <ol className="turns">
        {visible.map((turn) => (
          <li key={`${turn.id}:${earlier.size}`}>
            {isDecision(turn) ? (
              <>
                <DecisionPointView
                  sessionId={session.id}
                  decision={turn}
                  answer={answerOf(turn.id)}
                  onAnswer={answer}
                />
                {(() => { const f = feedbackOf(answerOf(turn.id)?.id); return f ? <FeedbackCard row={f} /> : null; })()}
              </>
            ) : (
              <p className={`turn turn-${turn.speaker}`}>
                <strong>{turn.speaker === 'therapist' ? t.speakerTherapist : t.speakerClient}:</strong> {turn.text}
              </p>
            )}
          </li>
        ))}
      </ol>
      {finished && (
        <section aria-labelledby="notes-h" className="card">
          <h2 id="notes-h">{t.notesHeading}</h2>
          <p><strong>{t.notesGoals}:</strong> {session.notes.goals}</p>
          <p><strong>{t.notesAlliance}:</strong> {session.notes.alliance}</p>
          <p><strong>{t.notesFormulation}:</strong> {session.notes.formulation_update}</p>
        </section>
      )}
      {finished && (
        <div>
          <p className="muted">{t.redoNote}</p>
          <button
            type="button" className="btn"
            onClick={() => { restarted.current = true; setEarlier(new Set(decisions.filter((d) => d.sessionId === session.id).map((d) => d.id))); }}
          >
            {t.redo}
          </button>
        </div>
      )}
      <p><Link to={modulePath(stage, slug)}>{t.backToModule}</Link></p>
    </div>
  );
}
