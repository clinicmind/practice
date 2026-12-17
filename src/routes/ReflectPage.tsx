import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../i18n';
import { Illustration } from '../illustrations/Illustration';
import { clearReflectionDraft, loadReflectionDraft, saveReflectionDraft } from '../progress/reflectionDrafts';
import type { Reflection } from '../progress/types';
import { modulePath } from '../stages';
import { useStore } from '../StoreContext';
import { FallbackNotice, useGate } from './ModuleGate';
import { PrologueLetter } from '../prologue/PrologueLetter';
import { ThenNowSection } from '../growth/ThenNow';

function PromptForm({ moduleSlug, promptId, text, entries, onSave }: {
  moduleSlug: string; promptId: string; text: string; entries: Reflection[]; onSave: (promptId: string, value: string) => Promise<void>;
}) {
  const s = useT();
  const t = s.reflect;
  const [value, setValue] = useState(() => loadReflectionDraft(moduleSlug, promptId));
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const id = `reflect-${promptId}`;
  const sorted = [...entries].reverse().sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));

  async function submit() {
    if (saving) return;
    setSaving(true);
    setError(false);
    setSaved(false);
    try {
      await onSave(promptId, value);
      clearReflectionDraft(moduleSlug, promptId);
      setValue('');
      setSaved(true);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="card">
      <label htmlFor={id}>{text}</label>
      <textarea id={id} rows={4} value={value} onChange={(e) => { setValue(e.target.value); setSaved(false); saveReflectionDraft(moduleSlug, promptId, e.target.value); }} />
      {error && <p role="alert" className="error">{t.saveError}</p>}
      {saved && <p role="status">{t.saved}</p>}
      <button type="button" className="btn primary" disabled={value.trim().length === 0 || saving} onClick={() => void submit()}>
        {t.save}
      </button>
      {sorted.length > 0 && (
        <ul aria-label={t.earlier(text)} className="attempt-list">
          {sorted.map((r) => (
            <li key={r.id}>
              <time dateTime={r.createdAt} className="muted">{new Date(r.createdAt).toLocaleString()}</time>
              <br />
              {r.text}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ReflectPage() {
  const s = useT();
  const t = s.reflect;
  const { stage, slug, bundle, attempts } = useGate();
  const store = useStore();
  const [entries, setEntries] = useState<Reflection[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    store.listReflections(slug).then((r) => live && setEntries(r), () => live && setFailed(true));
    return () => { live = false; };
  }, [store, slug]);

  async function save(promptId: string, value: string) {
    await store.saveReflection({ moduleSlug: slug, promptId, text: value });
    setEntries(await store.listReflections(slug));
  }

  if (failed) return <p role="alert" className="error">{t.saveError}</p>;
  if (!entries) return <p>{s.common.loading}</p>;
  return (
    <div>
      <div className="reflect-head">
        <h1>{t.heading(bundle.meta.title)}</h1>
        {/* Desktop only: hidden on a phone, where it would push the writing box down (styles.css). */}
        <Illustration name="reflect-header" className="reflect-art" sizes="12rem" />
      </div>
      <FallbackNotice />
      <p className="muted">{t.prepRelation}</p>
      <PrologueLetter slug={slug} />
      {bundle.meta.reflection_prompts.map((p) => (
        <PromptForm key={p.id} moduleSlug={slug} promptId={p.id} text={p.text} entries={entries.filter((e) => e.promptId === p.id)} onSave={save} />
      ))}
      <ThenNowSection slug={slug} attempts={attempts} clientOf={(id) => bundle.drills.find((d) => d.id === id)?.client} />
      <p><Link to={modulePath(stage, slug)}>{t.backToModule}</Link></p>
    </div>
  );
}
