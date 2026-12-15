import { useId, useState } from 'react';
import { useT } from '../i18n';
import { canRelease, COMMENT_MAX, feedbackState, type FeedbackRow, type Score } from './model';
import { SCORES } from './scoreLabels';

type Message = 'saved' | 'error' | 'empty' | null;

/**
 * The supervisor's score and comment for one response. `onSave` resolves with the saved row, or rejects; this component
 * never shows or logs the response, only the comment the supervisor is typing.
 */
export function FeedbackForm({ attemptId, row, onSave }: {
  attemptId: string;
  row: FeedbackRow | null;
  onSave: (input: { score: Score | null; comment: string }, release: boolean) => Promise<void>;
}) {
  const s = useT();
  const t = s.feedback;
  const uid = useId();
  const [score, setScore] = useState<Score | null>(row?.score ?? null);
  const [comment, setComment] = useState(row?.comment ?? '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const state = feedbackState(row);
  const released = row?.status === 'released';

  async function save(release: boolean) {
    if (busy) return;
    if (release && !canRelease(score, comment)) { setMessage('empty'); return; }
    setBusy(true);
    setMessage(null);
    try {
      await onSave({ score, comment }, release);
      setMessage('saved');
    } catch {
      setMessage('error'); // what was typed stays in the box
    } finally {
      setBusy(false);
    }
  }

  const name = `${uid}-score-${attemptId}`;
  return (
    <div className="feedback-form">
      <p className="fb-title"><strong>{t.supervisor.heading}</strong> <span className={state === 'none' ? 'badge' : 'badge flag'}>{t.state[state]}</span></p>
      <fieldset>
        <legend>{t.supervisor.scoreLegend}</legend>
        <div className="fb-scores">
          {SCORES.map((n) => (
            <label key={n} className="check">
              <input type="radio" name={name} checked={score === n} onChange={() => setScore(n)} />
              <span>{n} {t.score[n]}</span>
            </label>
          ))}
          <label className="check">
            <input type="radio" name={name} checked={score === null} onChange={() => setScore(null)} />
            <span>{t.supervisor.noScore}</span>
          </label>
        </div>
      </fieldset>
      <label htmlFor={`${uid}-c`}>{t.supervisor.commentLabel}</label>
      <textarea id={`${uid}-c`} rows={3} maxLength={COMMENT_MAX} value={comment} onChange={(e) => setComment(e.target.value)} aria-describedby={`${uid}-n`} />
      <p id={`${uid}-n`} className="muted">{t.supervisor.commentCount(comment.length, COMMENT_MAX)}</p>
      <p className="fb-actions">
        {released ? (
          <button type="button" className="btn primary" disabled={busy} onClick={() => void save(true)}>{busy ? t.supervisor.saving : t.supervisor.saveChanges}</button>
        ) : (
          <>
            <button type="button" className="btn" disabled={busy} onClick={() => void save(false)}>{busy ? t.supervisor.saving : t.supervisor.saveDraft}</button>{' '}
            <button type="button" className="btn primary" disabled={busy} onClick={() => void save(true)}>{t.supervisor.release}</button>
          </>
        )}
      </p>
      {message === 'saved' && <p role="status" className="muted">{t.supervisor.saved}</p>}
      {message === 'empty' && <p role="alert" className="error">{t.supervisor.nothingToRelease}</p>}
      {message === 'error' && <p role="alert" className="error">{t.supervisor.saveError}</p>}
    </div>
  );
}
