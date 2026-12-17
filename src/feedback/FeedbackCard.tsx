import { useEffect, useId } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useT } from '../i18n';
import type { FeedbackCore } from './model';
import { markSeen } from './unread';

const day = (iso: string) => iso.slice(0, 10);

/** The supervisor's score and comment, as the student reads it. Only ever given a released row. */
export function FeedbackScore({ row }: { row: FeedbackCore }) {
  const t = useT().feedback;
  return (
    <>
      {row.score !== null && <p><strong>{t.scoreLine(row.score, t.score[row.score] ?? '')}</strong></p>}
      {row.comment !== '' && <p className="fb-comment">{row.comment}</p>}
      <p className="muted">{t.student.updated(day(row.updatedAt))}</p>
    </>
  );
}

/** Shown under a practice question the student has answered, when the supervisor released feedback on it. */
export function FeedbackCard({ row }: { row: FeedbackCore }) {
  const t = useT().feedback;
  const id = useId();
  const userId = useAuth().profile?.id;
  useEffect(() => {
    if (userId) markSeen(localStorage, userId, [row]);
  }, [userId, row]);
  return (
    <section className="card feedback-card" aria-labelledby={id}>
      <h2 id={id}>{t.student.cardHeading}</h2>
      <FeedbackScore row={row} />
    </section>
  );
}
