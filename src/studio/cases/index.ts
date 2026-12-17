import type { Locale } from '../../i18n';
import type { StudioCase } from '../types';

/** The case texts load with the studio page, in the reader's language only. Simplified Chinese is generated. */
export async function loadCases(locale: Locale): Promise<StudioCase[]> {
  if (locale === 'zh-Hant') return (await import('./zh-Hant')).casesZhHant;
  if (locale === 'zh-Hans') return (await import('./zh-Hans')).casesZhHans;
  return (await import('./en')).casesEn;
}
