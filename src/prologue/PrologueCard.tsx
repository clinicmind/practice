import { Link } from 'react-router-dom';
import { useT } from '../i18n';
import { usePrologue } from './PrologueContext';
import { loadPrologue } from './storage';

/** On the home page, above the course: an invitation before the first module, then a quiet way back. */
export function PrologueCard() {
  const s = useT();
  const { enabled, storage } = usePrologue();
  if (!enabled) return null;
  const done = loadPrologue(storage) !== null;
  if (done) return <p className="prologue-again"><Link to="/prologue">{s.prologue.card.again}</Link></p>;
  return (
    <section className="prologue-card" aria-labelledby="prologue-card-h">
      <h2 id="prologue-card-h">{s.prologue.card.heading}</h2>
      <p>{s.prologue.card.body}</p>
      <Link className="btn primary" to="/prologue">{s.prologue.card.start}</Link>
    </section>
  );
}
