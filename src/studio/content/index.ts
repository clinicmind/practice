import type { Locale } from '../../i18n';
import type { StudioCase } from '../types';
import type { StudioUi } from './en';

export interface StudioContent { ui: StudioUi; cases: StudioCase[] }

/**
 * The studio's interface text and cases load with the studio page, in the reader's language only, so none of it is
 * in the first download. Simplified Chinese is generated from zh-Hant.ts by `npm run content`.
 */
export async function loadStudioContent(locale: Locale): Promise<StudioContent> {
  if (locale === 'zh-Hant') { const m = await import('./zh-Hant'); return { ui: m.uiZhHant, cases: m.casesZhHant }; }
  if (locale === 'zh-Hans') { const m = await import('./zh-Hans'); return { ui: m.uiZhHans, cases: m.casesZhHans }; }
  const m = await import('./en');
  return { ui: m.uiEn, cases: m.casesEn };
}
