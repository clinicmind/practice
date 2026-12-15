import { Meter } from '../components/Meter';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { rememberReturnTo } from '../auth/returnTo';
import { DrillCard } from '../components/DrillCard';
import { useAmbience } from '../ambience/AmbienceContext';
import { Illustration, LEVEL_ICONS } from '../illustrations/Illustration';
import { loadModels, loadModule, loadStage } from '../content/client';
import { LEVELS, type Level, type ModuleBundle } from '../content/schema';
import { useLocale, useT } from '../i18n';
import { loadDraft } from '../progress/drafts';
import { itemMet } from '../progress/rules';
import type { Attempt, NewAttempt } from '../progress/types';
import { modulePath, useStageParam } from '../stages';
import { useStore } from '../StoreContext';
import { FallbackNotice, useGateOptional } from './ModuleGate';
import { FeedbackCard } from '../feedback/FeedbackCard';
import { useReleasedFeedback, useStudentFeedbackApi } from '../feedback/FeedbackContext';

/** The card shown when a level is finished. It also rings the soft completion bell, if a soundscape is playing. */
function LevelDone() {
  const s = useT();
  const { controller } = useAmbience();
  useEffect(() => { controller.chime(); }, [controller]);
  return (
    <div className="card level-done">
      <Illustration name="level-complete" sizes="10rem" />
      <p>{s.drillsPage.levelDone}</p>
    </div>
  );
}

export function DrillsPage() {
  const s = useT();
  const { locale } = useLocale();
  const { slug = '', level = '' } = useParams();
  const stage = useStageParam();
  const store = useStore();
  const contentLocale = useGateOptional()?.contentLocale ?? 'en';
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const here = useLocation();
  const restored = useRef(false);
  const [bundle, setBundle] = useState<ModuleBundle | null>(null);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  // Supervisor feedback: only for a signed-in student with the switch on (otherwise the api is null and nothing is requested).
  const released = useReleasedFeedback(useStudentFeedbackApi(), 0);

  const questionRef = useRef<HTMLParagraphElement>(null);
  // Focus follows the learner's own Next/Previous; reopening on the right question after a reload does not take it.
  const navigated = useRef(false);
  useEffect(() => {
    if (navigated.current) {
      // Muse 2026-12-13: after Next on a phone the page stayed at the bottom. Go back to the top first,
      // then move focus without a second scroll (the sticky client bar can cover a scrolled-to element).
      window.scrollTo({ top: 0, left: 0 });
      questionRef.current?.focus({ preventScroll: true });
    }
    navigated.current = false;
  }, [index]);
  const goTo = (by: 1 | -1) => { navigated.current = true; setIndex((i) => i + by); };

  useEffect(() => {
    let live = true;
    setError(false);
    Promise.all([loadModule(slug, contentLocale, stage), store.listAttempts()])
      .then(([b, a]) => {
        if (!live) return;
        setBundle(b);
        setAttempts(a);
        if (!restored.current) {
          // Coming back after signing in again: reopen the question that has an unsaved answer.
          restored.current = true;
          // Otherwise open on the first question that has no answer yet, not on the first question.
          const ds = b.drills.filter((d) => d.level === level);
          const draft = ds.findIndex((d) => loadDraft(d.id));
          const fresh = ds.findIndex((d) => !a.some((x) => x.itemId === d.id));
          const start = draft >= 0 ? draft : fresh;
          if (start > 0) setIndex(start);
        }
      })
      .catch(() => live && setError(true));
    return () => { live = false; };
  }, [stage, slug, level, store, reload, contentLocale]);

  const submit = useCallback(
    async (a: NewAttempt) => {
      const saved = await store.saveAttempt(a);
      setAttempts(await store.listAttempts());
      return saved;
    },
    [store],
  );

  async function reauth() {
    rememberReturnTo(here.pathname + here.search);
    await signOut().catch(() => {});
    navigate('/login', { replace: true, state: { from: here.pathname + here.search } });
  }

  if (error) {
    return (
      <div>
        <p role="alert" className="error">{s.drillsPage.loadError}</p>
        <button type="button" className="btn" onClick={() => setReload((n) => n + 1)}>{s.common.retry}</button>
      </div>
    );
  }
  if (!bundle) return <p>{s.common.loading}</p>;

  const lv = level as Level;
  const drills = bundle.drills.filter((d) => d.level === (LEVELS.includes(lv) ? lv : undefined));
  const met = drills.filter((d) => itemMet(attempts, d.id)).length;
  const drill = drills[index];

  return (
    <div>
      <h1 className="with-icon">
        {LEVELS.includes(lv) && <Illustration name={LEVEL_ICONS[lv]} className="level-icon" sizes="3rem" />}
        <span>{s.drillsPage.heading(s.levels[lv] ?? level)}</span>
      </h1>
      <FallbackNotice />
      <p className="progress-line"><Meter met={met} total={drills.length} /> <span aria-live="polite">{s.drillsPage.progress(met, drills.length)}</span></p>
      {drill ? (
        <>
          <div className="question-nav">
            <p ref={questionRef} tabIndex={-1} className="muted">{s.drill.questionOf(index + 1, drills.length)}</p>
            {index > 0 && <button type="button" className="btn" onClick={() => goTo(-1)}>{s.drill.previous}</button>}
          </div>
          <DrillCard
            key={drill.id}
            drill={drill}
            contentKey={contentLocale}
            attempts={attempts.filter((a) => a.itemId === drill.id)}
            onSubmit={submit}
            getModel={async () => {
              const models = await loadModels(slug, contentLocale, stage);
              const m = models[drill.id];
              if (!m) throw new Error('missing model');
              return m;
            }}
            getOtherModel={async () => {
              // Extras: the example in the other language, only if that language's module is reviewed.
              // The other language: English for a Chinese module; for an English one, the language on screen when it is Chinese.
              const other = contentLocale === 'en' ? (locale === 'en' ? 'zh-Hant' : locale) : 'en';
              const entry = (await loadStage(other, stage)).modules.find((m) => m.slug === slug);
              if (!entry?.reviewed) return null;
              const m = (await loadModels(slug, other, stage))[drill.id];
              return m ? { locale: other, model: m } : null;
            }}
            onNext={() => goTo(1)}
            onReauth={() => void reauth()}
          />
          {released.status === 'ready' && (() => {
            const mine = new Set(attempts.filter((a) => a.itemId === drill.id).map((a) => a.id));
            const row = released.rows.filter((r) => mine.has(r.attemptId)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
            return row ? <FeedbackCard row={row} /> : null;
          })()}
        </>
      ) : (
        <LevelDone />
      )}
      <p><Link to={modulePath(stage, slug)}>{s.drillsPage.backToModule}</Link></p>
    </div>
  );
}
