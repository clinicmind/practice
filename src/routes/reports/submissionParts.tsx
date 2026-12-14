import { useId, useRef, useState, type RefObject } from 'react';
import { maskAll } from '../../../packages/deid/src';
import { useT } from '../../i18n';
import { importText } from '../../reports/importText';
import { KINDS, dueDay, periodsUpTo, type Kind } from '../../reports/periods';
import type { Schedule } from '../../reports/ReportsContext';

/** Which of the three things this submission is. Required: nothing is preselected. */
export function KindPicker({ value, onChange }: { value: Kind | null; onChange: (k: Kind) => void }) {
  const s = useT().submissions;
  return (
    <fieldset className="field">
      <legend>{s.kindLabel}</legend>
      {KINDS.map((k) => (
        <label key={k} className="check">
          <input type="radio" name="submission-kind" value={k} checked={value === k} onChange={() => onChange(k)} />
          <span>{s.kinds[k]}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** The period this is for: the current one or an earlier one (late). Hidden when there is no schedule. */
export function PeriodPicker({ schedule, value, onChange }: { schedule: Schedule | null; value: string | null; onChange: (p: string) => void }) {
  const s = useT().submissions;
  const id = useId();
  if (!schedule?.start || !schedule.current) return <p className="muted">{s.noSchedule}</p>;
  const periods = periodsUpTo(schedule.start, schedule.current);
  const chosen = value ?? schedule.current;
  return (
    <div className="field">
      <label htmlFor={id}>{s.periodLabel}</label>
      <select id={id} value={chosen} onChange={(e) => onChange(e.target.value)}>
        {periods.map((p) => (
          <option key={p} value={p}>
            {s.periodOption(p, dueDay(p))} {p === schedule.current ? s.currentTag : `(${s.lateTag})`}
          </option>
        ))}
      </select>
      {chosen !== schedule.current && <p role="status" className="notice">{s.lateNote}</p>}
    </div>
  );
}

/** Reads the text out of a .docx, .txt or .md file in the browser. The file itself is never sent. */
export function ImportButton({ onText }: { onText: (text: string) => void }) {
  const s = useT().submissions;
  const id = useId();
  const [state, setState] = useState<{ busy: boolean; note: string | null; error: boolean }>({ busy: false, note: null, error: false });
  const inputRef = useRef<HTMLInputElement>(null);
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setState({ busy: true, note: s.importing, error: false });
    const r = await importText(file).catch(() => ({ ok: false as const, error: 'read' as const }));
    if (inputRef.current) inputRef.current.value = ''; // the same file can be chosen again
    if (r.ok) { onText(r.text); setState({ busy: false, note: s.imported, error: false }); }
    else setState({ busy: false, note: s.importErrors[r.error], error: true });
  };
  return (
    <div className="field">
      <label htmlFor={id}>{s.importLabel}</label>
      <p className="muted" id={`${id}-help`}>{s.importHelp}</p>
      <input
        id={id} ref={inputRef} type="file" accept=".docx,.txt,.md,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        aria-describedby={`${id}-help`} disabled={state.busy} onChange={(e) => void onFile(e.target.files?.[0])}
      />
      {state.note && <p role={state.error ? 'alert' : 'status'} className={state.error ? 'error' : 'muted'}>{state.note}</p>}
    </div>
  );
}

/** Replace every place a name or detail appears, so one missed spot does not give it away. */
export function MaskTool({ text, onText, textarea }: { text: string; onText: (t: string) => void; textarea: RefObject<HTMLTextAreaElement | null> }) {
  const s = useT().submissions.mask;
  const id = useId();
  const [find, setFind] = useState('');
  const [replacement, setReplacement] = useState('');
  const [done, setDone] = useState<number | null>(null);
  const useSelection = () => {
    const ta = textarea.current;
    if (!ta) return;
    const picked = ta.value.slice(ta.selectionStart ?? 0, ta.selectionEnd ?? 0).trim();
    if (picked) { setFind(picked); setDone(null); }
  };
  const run = () => {
    const r = maskAll(text, find, replacement.trim() || s.placeholder);
    if (r.count > 0) onText(r.text);
    setDone(r.count);
  };
  return (
    <fieldset className="field">
      <legend>{s.heading}</legend>
      <p className="muted">{s.help}</p>
      <div className="row">
        <label htmlFor={`${id}-find`}>{s.find}</label>
        <input id={`${id}-find`} type="text" value={find} maxLength={80} onChange={(e) => { setFind(e.target.value); setDone(null); }} />
        <button type="button" className="btn" onMouseDown={(e) => e.preventDefault()} onClick={useSelection}>{s.useSelection}</button>
      </div>
      <div className="row">
        <label htmlFor={`${id}-with`}>{s.with}</label>
        <input id={`${id}-with`} type="text" value={replacement} maxLength={40} placeholder={s.placeholder} onChange={(e) => setReplacement(e.target.value)} />
        <button type="button" className="btn" disabled={find.trim() === ''} onClick={run}>{s.button}</button>
      </div>
      {done !== null && <p role="status" className="muted">{s.done(done)}</p>}
    </fieldset>
  );
}
