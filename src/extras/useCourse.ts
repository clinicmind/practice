import { useCallback, useEffect, useState } from 'react';
import { loadModule, loadStage, loadStages, type ContentLocale } from '../content/client';
import type { Drill, ModuleBundle } from '../content/schema';
import { useAuth } from '../auth/AuthContext';
import { useLocale } from '../i18n';
import { LEVELS } from '../content/schema';
import { reviewedPrefix, unlockedLevels, unlockedModules } from '../progress/rules';
import { stageIsOpen, useOpenStageReader } from '../progress/stageAccess';
import type { Attempt, Decision, Reflection } from '../progress/types';
import { useGrantReader } from '../progress/unlocks';
import { useStore } from '../StoreContext';

/** One practice question the student can already open, with the module it belongs to. */
export interface OpenItem {
  stage: string;
  slug: string;
  moduleTitle: string;
  contentLocale: ContentLocale;
  drill: Drill;
  bundle: ModuleBundle;
}
export interface CourseData {
  items: OpenItem[];
  attempts: Attempt[];
  reflections: Reflection[];
  /** Walkthrough decisions (the growth features read them for the next step and badges). */
  decisions: Decision[];
}
export type CourseState =
  | { status: 'loading' }
  | { status: 'error'; reload: () => void }
  /** `reload` reads everything again without going back to "loading". */
  | { status: 'ready'; data: CourseData; reload: () => void };

/**
 * Everything the student can open right now: stages their class has opened, reviewed modules only,
 * modules whose earlier walkthrough is done, levels that are unlocked. Mirrors useStageData, over every stage.
 */
export function useCourse(): CourseState {
  const store = useStore();
  const readGrants = useGrantReader();
  const readOpenStages = useOpenStageReader();
  const { locale } = useLocale();
  const isGuest = useAuth().status === 'guest'; // self-study: nothing is locked, as in useStageData
  const [state, setState] = useState<CourseState>({ status: 'loading' });
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    (async () => {
      const stages = await loadStages('en');
      const open = stages.length > 1 ? await readOpenStages() : 'all';
      const [attempts, decisions, reflections, grants] = await Promise.all([
        store.listAttempts(), store.listDecisions(), store.listReflections(), readGrants(),
      ]);
      const items: OpenItem[] = [];
      for (const st of stages) {
        if (!stageIsOpen(open, st.stage)) continue;
        const index = await loadStage('en', st.stage);
        const prefix = reviewedPrefix(index.modules);
        let zh: Awaited<ReturnType<typeof loadStage>> | undefined;
        if (locale !== 'en') {
          try { zh = await loadStage(locale, st.stage); } catch { zh = undefined; }
        }
        const loaded = await Promise.all(prefix.map(async (m) => {
          const zhEntry = zh?.modules.find((z) => z.slug === m.slug);
          if (zhEntry?.reviewed) {
            try { return { bundle: await loadModule(m.slug, locale, st.stage), contentLocale: locale as ContentLocale, title: zhEntry.title }; } catch { /* English */ }
          }
          return { bundle: await loadModule(m.slug, 'en', st.stage), contentLocale: 'en' as ContentLocale, title: m.title };
        }));
        const unlocked = isGuest ? prefix.map((m) => m.slug) : unlockedModules(decisions, prefix.map((m, i) => ({ slug: m.slug, sessions: loaded[i].bundle.sessions, standalone: m.standalone })));
        prefix.forEach((m, i) => {
          if (!unlocked.includes(m.slug)) return;
          const { bundle, contentLocale, title } = loaded[i];
          const levels = isGuest ? [...LEVELS] : unlockedLevels(attempts, bundle.drills, grants[m.slug] ?? []);
          for (const drill of bundle.drills) {
            if (levels.includes(drill.level)) items.push({ stage: st.stage, slug: m.slug, moduleTitle: title, contentLocale, drill, bundle });
          }
        });
      }
      if (live) setState({ status: 'ready', data: { items, attempts, reflections, decisions }, reload });
    })().catch(() => live && setState({ status: 'error', reload }));
    return () => { live = false; };
  }, [store, readGrants, readOpenStages, locale, isGuest, tick, reload]);

  return state;
}
