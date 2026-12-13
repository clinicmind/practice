import { useEffect, useId, useState } from 'react';
import type { Model } from '../content/schema';
import { loadCjkFonts } from '../fonts/loadCjk';
import { useT } from '../i18n';

export type OtherModel = { locale: 'en' | 'zh-Hant' | 'zh-Hans'; model: Model };

/**
 * Fading support. While writing, level 1 lists the criteria; levels 2 and 3 fold them behind a button.
 * (The self-check after submitting always shows them, so this component is only for the writing step.)
 */
export function CriteriaPeek({ criteria, fold }: { criteria: readonly string[]; fold: boolean }) {
  const x = useT().practiceExtras.scaffold;
  const uid = useId();
  const [open, setOpen] = useState(false);
  const shown = !fold || open;
  return (
    <section className="criteria-peek" aria-labelledby={`${uid}-h`}>
      {/* The heading is on the page, not only a hidden label: it names the list, and for a folded list it says what the button opens. */}
      <h2 className="h-sub" id={`${uid}-h`}>{x.heading}</h2>
      {fold && (
        <button type="button" className="btn" aria-expanded={open} aria-controls={`${uid}-list`} onClick={() => setOpen((v) => !v)}>
          {open ? x.hide : x.show}
        </button>
      )}
      {shown && (
        <ul id={`${uid}-list`} aria-labelledby={`${uid}-h`} className="criteria-list">
          {criteria.map((c, i) => <li key={i}>{c}</li>)}
        </ul>
      )}
    </section>
  );
}

/**
 * After the example response is shown: a button that shows the same example in the other language.
 * It renders nothing when that language has no reviewed version, or when loading it fails.
 */
export function OtherLanguageModel({ load }: { load: () => Promise<OtherModel | null> }) {
  const x = useT().practiceExtras.otherModel;
  const uid = useId();
  const [other, setOther] = useState<OtherModel | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let live = true;
    load().then((o) => { if (live) { setOther(o); if (o?.locale === 'zh-Hant') loadCjkFonts(); /* zh-Hans uses the system's Simplified Chinese fonts */ } }, () => { if (live) setOther(null); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!other) return null;
  const zh = other.locale !== 'en';
  const heading = zh ? x.headingZh : x.headingEn;
  return (
    <section className="other-model">
      <button type="button" className="btn" aria-expanded={open} aria-controls={`${uid}-m`} onClick={() => setOpen((v) => !v)}>
        {open ? x.hide : zh ? x.compareZh : x.compareEn}
      </button>
      {open && (
        <section id={`${uid}-m`} className="model" role="region" aria-labelledby={`${uid}-h`} lang={other.locale}>
          <h3 id={`${uid}-h`}>{heading}</h3>
          <blockquote>{other.model.model_response}</blockquote>
          <p>{other.model.why}</p>
          <p>{other.model.avoid}</p>
        </section>
      )}
    </section>
  );
}
