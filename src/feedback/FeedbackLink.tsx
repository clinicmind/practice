import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useT } from '../i18n';
import { useReleasedDecisionFeedback, useReleasedFeedback, useStudentFeedbackApi } from './FeedbackContext';
import { unreadIds } from './unread';

/** The home page's way in to /feedback, with how many are new. Nothing at all when feedback is off or this is not a student of a cohort. */
export function FeedbackLink() {
  const api = useStudentFeedbackApi();
  if (!api) return null;
  return <Inner />;
}

function Inner() {
  const t = useT().feedback;
  const api = useStudentFeedbackApi();
  const userId = useAuth().profile?.id ?? '';
  const released = useReleasedFeedback(api);
  const releasedDecisions = useReleasedDecisionFeedback(api);
  const n = (released.status === 'ready' ? unreadIds(localStorage, userId, released.rows).length : 0)
    + (releasedDecisions.status === 'ready' ? unreadIds(localStorage, userId, releasedDecisions.rows).length : 0);
  return (
    <p className="feedback-link">
      <Link to="/feedback" aria-label={n > 0 ? t.navNew(n) : undefined}>{t.nav}{n > 0 && <>{' '}<span className="badge flag" aria-hidden="true">{n}</span></>}</Link>
    </p>
  );
}
