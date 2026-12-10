import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { en, type Strings } from './en';
import { zhHant } from './zh-Hant';
// Generated from zh-Hant.ts by `npm run content` (scripts/zh-hans.ts). Not committed, never edited by hand.
import { zhHans } from './zh-Hans';
import { loadCjkFonts } from '../fonts/loadCjk';
import { loadStages } from '../content/client';

export type Locale = 'en' | 'zh-Hant' | 'zh-Hans';
export const LOCALES: readonly Locale[] = ['en', 'zh-Hant', 'zh-Hans'];
export const LOCALE_KEY = 'cm.practice.locale';

/** What the switch button shows for each language: always the language's own name. */
export const LOCALE_NAME: Record<Locale, string> = { en: 'English', 'zh-Hant': '繁體中文', 'zh-Hans': '简体中文' };

const STRINGS: Record<Locale, Strings> = { en, 'zh-Hant': zhHant, 'zh-Hans': zhHans };

export const isLocale = (v: unknown): v is Locale => v === 'en' || v === 'zh-Hant' || v === 'zh-Hans';

/**
 * A saved choice wins. Otherwise a browser language starting with "zh" gives Traditional Chinese.
 * (Simplified Chinese is never picked for the learner: it is offered as a switch option only once it exists, see useAvailableLocales.)
 */
export function detectLocale(
  storage: Pick<Storage, 'getItem'> | undefined = safeLocalStorage(),
  languages: readonly string[] = browserLanguages(),
): Locale {
  try {
    const saved = storage?.getItem(LOCALE_KEY);
    if (isLocale(saved)) return saved;
  } catch {
    // Storage can be blocked; fall through to the browser language.
  }
  return languages.some((l) => l.toLowerCase().startsWith('zh')) ? 'zh-Hant' : 'en';
}

function safeLocalStorage(): Storage | undefined {
  try { return globalThis.localStorage; } catch { return undefined; }
}
function browserLanguages(): readonly string[] {
  const n = globalThis.navigator;
  if (!n) return [];
  return n.languages?.length ? n.languages : n.language ? [n.language] : [];
}

interface LocaleValue { locale: Locale; setLocale: (l: Locale) => void; /** Languages the switch offers. Simplified Chinese only when the build shipped reviewed zh-Hans content. */ available: readonly Locale[] }
const BASE_LOCALES: readonly Locale[] = ['en', 'zh-Hant'];
const LocaleContext = createContext<LocaleValue>({ locale: 'en', setLocale: () => {}, available: BASE_LOCALES });

/**
 * zh-Hans is generated and gated by REVIEW.md: with no zh-Hans row the build writes no zh-Hans files, so this request
 * fails (404, or the site's fallback page, which is not valid content) and the option never appears.
 */
function useHansAvailable(): boolean | null {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    loadStages('zh-Hans').then((list) => live && setOk(list.length > 0), () => live && setOk(false));
    return () => { live = false; };
  }, []);
  return ok;
}

export function LocaleProvider({ children, initial }: { children: ReactNode; initial?: Locale }) {
  const [locale, setState] = useState<Locale>(() => initial ?? detectLocale());
  const hans = useHansAvailable();
  // A saved choice of Simplified Chinese that no longer exists (content withdrawn) falls back to Traditional Chinese.
  // Not for an explicit `initial` (tests, previews).
  const effective: Locale = initial === undefined && hans === false && locale === 'zh-Hans' ? 'zh-Hant' : locale;
  useEffect(() => {
    document.documentElement.lang = effective;
    if (effective === 'zh-Hant') loadCjkFonts();
  }, [effective]);
  const setLocale = useCallback((l: Locale) => {
    setState(l);
    try { safeLocalStorage()?.setItem(LOCALE_KEY, l); } catch { /* the choice still applies for this visit */ }
  }, []);
  const available = useMemo<readonly Locale[]>(() => (hans ? [...BASE_LOCALES, 'zh-Hans'] : BASE_LOCALES), [hans]);
  const value = useMemo(() => ({ locale: effective, setLocale, available }), [effective, setLocale, available]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export const useLocale = (): LocaleValue => useContext(LocaleContext);
export const useT = (): Strings => STRINGS[useContext(LocaleContext).locale];
