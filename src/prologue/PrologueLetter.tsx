import { useT } from '../i18n';
import { usePrologue } from './PrologueContext';
import { loadPrologue } from './storage';

/** On the last module's reflection, the sentence the student wrote before meeting M comes back. */
export function PrologueLetter({ slug, storage }: { slug: string; storage?: Storage }) {
  const s = useT();
  const ctx = usePrologue();
  if (!ctx.enabled || slug !== 'termination') return null;
  const note = loadPrologue(storage ?? ctx.storage)?.note;
  if (!note) return null;
  return (
    <aside className="prologue-letter" aria-labelledby="prologue-letter-h">
      <p id="prologue-letter-h" className="prologue-letter-h">{s.prologue.letter.returnHeading}</p>
      <blockquote><p>{note}</p></blockquote>
    </aside>
  );
}
