import { useEffect, useState } from 'react';
import { useLocale } from '../i18n';
import { loadStudioContent, type StudioContent } from './content';

/** The studio's texts and cases in the reader's language; undefined only while the first language loads. */
export function useStudioContent(): StudioContent | undefined {
  const { locale } = useLocale();
  const [content, setContent] = useState<StudioContent>();
  useEffect(() => {
    let live = true;
    void loadStudioContent(locale).then((c) => { if (live) setContent(c); });
    return () => { live = false; };
  }, [locale]);
  return content;
}

/** A saved date as the reader would write it. */
export const shortDate = (iso: string, locale: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' });
};
