import { useEffect, useState } from 'react';
import { loadStage, loadStages } from '../content/client';
import { useLocale } from '../i18n';

export interface LandingStage { stage: string; title: string; modules: number }
export type LandingStages = { status: 'loading' } | { status: 'error' } | { status: 'ready'; stages: LandingStage[] };

/**
 * The stages a visitor can practise and how many reviewed modules each has. English decides which stages and modules
 * exist (as everywhere in the app); a Chinese stage title is used once that stage has a reviewed Chinese module.
 * Reads only the public course files: no account, no backend.
 */
export function useLandingStages(): LandingStages {
  const { locale } = useLocale();
  const [state, setState] = useState<LandingStages>({ status: 'loading' });
  useEffect(() => {
    let live = true;
    (async () => {
      const list = await loadStages('en');
      const other = new Map<string, string>();
      if (locale !== 'en') {
        try { for (const s of await loadStages(locale)) other.set(s.stage, s.title); } catch { /* English titles */ }
      }
      const stages = (await Promise.all(list.map(async (s): Promise<LandingStage | null> => {
        const modules = (await loadStage('en', s.stage)).modules.filter((m) => m.reviewed).length;
        if (modules === 0) return null;
        let title = s.title;
        if (locale !== 'en' && other.has(s.stage)) {
          try {
            if ((await loadStage(locale, s.stage)).modules.some((m) => m.reviewed)) title = other.get(s.stage)!;
          } catch { /* English title */ }
        }
        return { stage: s.stage, title, modules };
      }))).filter((s): s is LandingStage => s !== null);
      if (live) setState({ status: 'ready', stages });
    })().catch(() => live && setState({ status: 'error' }));
    return () => { live = false; };
  }, [locale]);
  return state;
}
