import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../i18n';
import { useDeliberate } from './DeliberateContext';
import { EFFORTS, appendLog, type Effort } from './log';

/** After a round: how hard did it feel? The answer decides the advice, and the round goes in the log. */
export function EffortCheck({ stage, module, title, level, aim }: { stage: string; module: string; title: string; level: string; aim: string }) {
  const s = useT().deliberate.effort;
  const { storage } = useDeliberate();
  const [pick, setPick] = useState<Effort | null>(null);
  const [saved, setSaved] = useState<Effort | null>(null);
  const name = useId();
  if (saved) {
    return (
      <div className="effort-done" role="status">
        <p>{s.options[saved].advice}</p>
        <p><Link to="/practice/log">{s.toLog}</Link></p>
      </div>
    );
  }
  return (
    <form className="effort" onSubmit={(e) => {
      e.preventDefault();
      if (!pick) return;
      appendLog({ at: new Date().toISOString(), stage, module, title, level, aim, effort: pick }, storage);
      setSaved(pick);
    }}>
      <fieldset>
        <legend>{s.legend}</legend>
        {EFFORTS.map((k) => (
          <label key={k} className={pick === k ? 'effort-opt on' : 'effort-opt'}>
            <input type="radio" name={name} value={k} checked={pick === k} onChange={() => setPick(k)} />
            <span className="effort-label">{s.options[k].label}</span>
            <span className="effort-hint">{s.options[k].hint}</span>
          </label>
        ))}
      </fieldset>
      <button type="submit" className="btn primary" disabled={!pick}>{s.save}</button>
    </form>
  );
}
