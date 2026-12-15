import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { loadStage, loadStages, type ContentLocale } from '../content/client';
import { useLocale, useT } from '../i18n';
import type { Attempt } from '../progress/types';
import { modulePath } from '../stages';
import { useStore } from '../StoreContext';
import { FeedbackScore } from './FeedbackCard';
import { useReleasedFeedback, useStudentFeedbackApi } from './FeedbackContext';
import { markSeen, unreadIds } from './unread';

const LEVEL_OF: Record<string, 'easy' | 'medium' | 'hard'> = { e: 'easy', m: 'medium', h: 'hard' };
type Where = { stage: string; slug: string; title: string; level: 'easy' | 'medium' | 'hard' };

/** Every module title of every stage, in the language on screen when it exists, else English. */
async function moduleTitles(locale: ContentLocale): Promise<Map<string, { stage: string; title: string }>> {
  const out = new Map<string, { stage: string; title: string }>();
  try {
    for (const st of await loadStages('en')) {
      const index = await loadStage(locale, st.stage).catch(() => loadStage('en', st.stage));
      for (const m of index.modules) out.set(m.slug, { stage: st.stage, title: m.title });
    }
  } catch {
    // Without titles the page still lists the feedback; the question is named generically.
  }
  return out;
}

/** The student's released feedback, newest first. Reached from the home page; only students of a cohort have this route. */
export function FeedbackPage() {
  const s = useT();
  const t = s.feedback;
  const { locale } = useLocale();
  const store = useStore();
  const api = useStudentFeedbackApi();
  const userId = useAuth().profile?.id ?? '';
  const [reload, setReload] = useState(0);
  const released = useReleasedFeedback(api, reload);
  const [attempts, setAttempts] = useState<Map<string, Attempt>>(new Map());
  const [titles, setTitles] = useState<Map<string, { stage: string; title: string }>>(new Map());
  // Which ones were new when the page opened. They stay marked for this visit and are marked read for the next.
  const [fresh, setFresh] = useState<Set<string> | null>(null);

  useEffect(() => {
    let live = true;
    store.listAttempts().then((a) => live && setAttempts(new Map(a.map((x) => [x.id, x]))), () => {});
    moduleTitles(locale === 'en' ? 'en' : locale).then((m) => live && setTitles(m));
    return () => { live = false; };
  }, [store, locale]);

  useEffect(() => {
    if (released.status !== 'ready' || fresh !== null) return;
    setFresh(new Set(unreadIds(localStorage, userId, released.rows)));
    markSeen(localStorage, userId, released.rows);
  }, [released, fresh, userId]);

  const rows = useMemo(
    () => (released.status === 'ready' ? [...released.rows].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id)) : []),
    [released],
  );

  const where = (itemId: string): Where | null => {
    const m = itemId.match(/^(.*)-([emh])\d+$/);
    const mod = m ? titles.get(m[1]!) : undefined;
    return m && mod ? { stage: mod.stage, slug: m[1]!, title: mod.title, level: LEVEL_OF[m[2]!]! } : null;
  };

  return (
    <div>
      <h1>{t.student.pageHeading}</h1>
      <p className="lede">{t.student.intro}</p>
      {released.status === 'loading' && <p role="status">{s.common.loading}</p>}
      {released.status === 'missing' && <p role="status" className="notice">{t.student.needsMigration}</p>}
      {released.status === 'error' && (
        <div>
          <p role="alert" className="error">{t.student.loadError}</p>
          <button type="button" className="btn" onClick={() => setReload((n) => n + 1)}>{s.common.retry}</button>
        </div>
      )}
      {released.status === 'ready' && rows.length === 0 && <p>{t.student.empty}</p>}
      {rows.length > 0 && (
        <ul className="plain feedback-list" aria-label={t.student.pageHeading}>
          {rows.map((r) => {
            const a = attempts.get(r.attemptId);
            const w = a ? where(a.itemId) : null;
            return (
              <li key={r.id} className="card">
                <p className="muted">
                  <strong>{w ? `${w.title} · ${s.levels[w.level]}` : t.student.unknownItem}</strong>
                  {fresh?.has(r.id) && <>{' '}<span className="badge flag">{t.student.newBadge}</span></>}
                </p>
                {a && (
                  <>
                    <p className="muted">{t.student.yourResponse}</p>
                    <blockquote>{a.response}</blockquote>
                  </>
                )}
                <FeedbackScore row={r} />
                {w && <p><Link to={`${modulePath(w.stage, w.slug)}/drills/${w.level}`}>{t.student.openQuestion}</Link></p>}
              </li>
            );
          })}
        </ul>
      )}
      <p><Link to="/">{t.student.back}</Link></p>
    </div>
  );
}
