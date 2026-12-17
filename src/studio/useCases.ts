import { useEffect, useState } from 'react';
import { useLocale } from '../i18n';
import { loadCases } from './cases';
import type { StudioCase } from './types';

/** The cases in the reader's language; undefined while they load. */
export function useCases(): StudioCase[] | undefined {
  const { locale } = useLocale();
  const [cases, setCases] = useState<{ locale: string; list: StudioCase[] }>();
  useEffect(() => {
    let live = true;
    void loadCases(locale).then((list) => { if (live) setCases({ locale, list }); });
    return () => { live = false; };
  }, [locale]);
  return cases?.locale === locale ? cases.list : cases?.list;
}

/** A saved date as the reader would write it. */
export const shortDate = (iso: string, locale: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' });
};
