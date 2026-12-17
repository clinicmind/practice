import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { loadModule, loadStage, loadStages, type ContentLocale } from '../content/client';
import { isDecision } from '../content/schema';
import { useLocale, useT } from '../i18n';
import type { Attempt, Decision } from '../progress/types';
import { modulePath } from '../stages';
import { useStore } from '../StoreContext';
import { FeedbackScore } from './FeedbackCard';
import { useReleasedDecisionFeedback, useReleasedFeedback, useStudentFeedbackApi } from './FeedbackContext';
import type { DecisionFeedbackRow, FeedbackRow } from './model';
import { markSeen, unreadIds } from './unread';

const LEVEL_OF: Record<string, 'easy' | 'medium' | 'hard'> = { e: 'easy', m: 'medium', h: 'hard' };
type Where = { stage: string; slug: string; title: string; level: 'easy' | 'medium' | 'hard' };
/** Where a walkthrough answer is, and what the student chose or wrote. All of it is the student's own, read back for context. */
type WalkInfo = { stage: string; slug: string; moduleTitle: string; sessionId: string; sessionTitle: string; answer: { choice?: string; text?: string } };
type Item = { kind: 'attempt'; row: FeedbackRow } | { kind: 'decision'; row: DecisionFeedbackRow };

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
  const releasedDecisions = useReleasedDecisionFeedback(api, reload);
  const [attempts, setAttempts] = useState<Map<string, Attempt>>(new Map());
  const [decisions, setDecisions] = useState<Map<string, Decision>>(new Map());
  const [walk, setWalk] = useState<Map<string, WalkInfo>>(new Map());
  const [titles, setTitles] = useState<Map<string, { stage: string; title: string }>>(new Map());
  // Which ones were new when the page opened. They stay marked for this visit and are marked read for the next.
  const [fresh, setFresh] = useState<Set<string> | null>(null);

  useEffect(() => {
    let live = true;
    store.listAttempts().then((a) => live && setAttempts(new Map(a.map((x) => [x.id, x]))), () => {});
    store.listDecisions().then((d) => live && setDecisions(new Map(d.map((x) => [x.id, x]))), () => {});
    moduleTitles(locale === 'en' ? 'en' : locale).then((m) => live && setTitles(m));
    return () => { live = false; };
  }, [store, locale]);

  const both = released.status === 'ready' && (releasedDecisions.status === 'ready' || releasedDecisions.status === 'missing' || releasedDecisions.status === 'error');
  useEffect(() => {
    if (!both || fresh !== null) return;
    const rows = [...released.rows, ...(releasedDecisions.status === 'ready' ? releasedDecisions.rows : [])];
    setFresh(new Set(unreadIds(localStorage, userId, rows)));
    markSeen(localStorage, userId, rows);
  }, [both, released, releasedDecisions, fresh, userId]);

  // Which module and session each released walkthrough answer belongs to, and what it said. Modules are read only for answers that have feedback.
  useEffect(() => {
    if (releasedDecisions.status !== 'ready' || decisions.size === 0 || titles.size === 0) return;
    let live = true;
    const wanted = releasedDecisions.rows.flatMap((r) => { const d = decisions.get(r.decisionRowId); return d ? [d] : []; });
    const slugs = [...new Set(wanted.map((d) => d.sessionId.replace(/-s\d+$/, '')))].filter((slug) => titles.has(slug));
    Promise.all(slugs.map(async (slug) => {
      const stage = titles.get(slug)!.stage;
      const bundle = await loadModule(slug, locale, stage).catch(() => loadModule(slug, 'en', stage)).catch(() => null);
      return [slug, bundle] as const;
    })).then((loaded) => {
      if (!live) return;
      const bundles = new Map(loaded);
      const out = new Map<string, WalkInfo>();
      for (const d of wanted) {
        const slug = d.sessionId.replace(/-s\d+$/, '');
        const mod = titles.get(slug);
        if (!mod) continue;
        const session = bundles.get(slug)?.sessions.find((x) => x.id === d.sessionId);
        const point = session?.turns.find((x) => isDecision(x) && x.id === d.decisionId);
        const option = point && isDecision(point) ? point.options?.find((o) => o.id === d.optionId) : undefined;
        out.set(d.id, {
          stage: mod.stage, slug, moduleTitle: mod.title, sessionId: d.sessionId, sessionTitle: session?.title ?? d.sessionId,
          answer: { ...(option && { choice: option.text }), ...(d.response && { text: d.response }) },
        });
      }
      setWalk(out);
    });
    return () => { live = false; };
  }, [releasedDecisions, decisions, titles, locale]);

  const items = useMemo<Item[]>(() => {
    const all: Item[] = [
      ...(released.status === 'ready' ? released.rows.map((row): Item => ({ kind: 'attempt', row })) : []),
      ...(releasedDecisions.status === 'ready' ? releasedDecisions.rows.map((row): Item => ({ kind: 'decision', row })) : []),
    ];
    return all.sort((a, b) => b.row.updatedAt.localeCompare(a.row.updatedAt) || b.row.id.localeCompare(a.row.id));
  }, [released, releasedDecisions]);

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
      {released.status === 'ready' && releasedDecisions.status === 'error' && (
        <div>
          <p role="alert" className="error">{t.student.loadError}</p>
          <button type="button" className="btn" onClick={() => setReload((n) => n + 1)}>{s.common.retry}</button>
        </div>
      )}
      {released.status === 'ready' && items.length === 0 && <p>{t.student.empty}</p>}
      {items.length > 0 && (
        <ul className="plain feedback-list" aria-label={t.student.pageHeading}>
          {items.map((item) => {
            if (item.kind === 'decision') {
              const r = item.row;
              const w = walk.get(r.decisionRowId);
              return (
                <li key={r.id} className="card">
                  <p className="muted">
                    <strong>{w ? t.student.walkthroughLabel(w.moduleTitle, w.sessionTitle) : t.student.unknownWalkthrough}</strong>
                    {fresh?.has(r.id) && <>{' '}<span className="badge flag">{t.student.newBadge}</span></>}
                  </p>
                  {w?.answer.choice && <><p className="muted">{t.student.yourChoice}</p><blockquote>{w.answer.choice}</blockquote></>}
                  {w?.answer.text && <><p className="muted">{t.student.yourResponse}</p><blockquote>{w.answer.text}</blockquote></>}
                  <FeedbackScore row={r} />
                  {w && <p><Link to={`${modulePath(w.stage, w.slug)}/walkthrough/${w.sessionId}`}>{t.student.openWalkthrough}</Link></p>}
                </li>
              );
            }
            const r = item.row;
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
