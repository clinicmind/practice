import { useId, useMemo, useRef, useState } from 'react';
import { useT } from '../i18n';
import { compareWithExpected } from './compare';
import { buildExport } from './exportPrompt';
import { parseReply, type Judgment, type Problem } from './importResult';
import { CALIBRATION, type CalibrationSample } from './samples';
import { clearManual, loadManual, saveManual } from './storage';

const MAX_PROBLEMS = 10;
type Strings = ReturnType<typeof useT>['aiManual'];

function describe(p: Problem, t: Strings): string {
  switch (p.kind) {
    case 'empty': return t.problems.empty();
    case 'not_json': return t.problems.not_json();
    case 'shape': return t.problems.shape();
    case 'bad_entry': return t.problems.bad_entry(p.position);
    case 'unknown_id': return t.problems.unknown_id(p.id);
    case 'duplicate_id': return t.problems.duplicate_id(p.id);
    case 'missing_id': return t.problems.missing_id(p.id);
    case 'criteria_count': return t.problems.criteria_count(p.id, p.count);
    case 'bad_judgment': return t.problems.bad_judgment(p.id, p.criterion + 1);
    case 'evidence_not_in_answer': return t.problems.evidence_not_in_answer(p.id, p.criterion + 1, p.evidence);
  }
}

const pct = (r: number) => Math.round(r * 100);
const byModule = (() => {
  const m = new Map<string, CalibrationSample[]>();
  for (const s of CALIBRATION) m.set(s.module, [...(m.get(s.module) ?? []), s]);
  return [...m.entries()];
})();

/**
 * Manual AI calibration, supervisor page, only in builds with the AI switch on. Uses the invented answers in
 * content/calibration and nothing else: no student attempt, no progress store, no database. The result is kept
 * in this browser's localStorage and can be cleared.
 */
export function AiManualPanel() {
  const t = useT().aiManual;
  const uid = useId();
  const saved = useMemo(() => loadManual(), []);
  const known = (ids: string[]) => ids.filter((id) => CALIBRATION.some((s) => s.id === id));
  const [selected, setSelected] = useState<Set<string>>(() => new Set(known(saved?.batch ?? [])));
  const [batch, setBatch] = useState<string[]>(() => known(saved?.batch ?? []));
  const [prompt, setPrompt] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [reply, setReply] = useState('');
  const [problems, setProblems] = useState<Problem[] | null>(null);
  const [result, setResult] = useState<{ results: Record<string, Judgment[]>; unsupported: number } | null>(() => {
    if (!saved?.result) return null;
    const ids = known(saved.batch);
    const ok = ids.length === saved.batch.length && ids.every((id) => saved.result!.results[id]?.length === 3);
    return ok ? { results: saved.result.results, unsupported: saved.result.results ? countUnsupported(saved.result.results) : 0 } : null;
  });
  const [cleared, setCleared] = useState(false);
  const promptRef = useRef<HTMLTextAreaElement>(null);

  const batchSamples = useMemo(() => CALIBRATION.filter((s) => batch.includes(s.id)), [batch]);
  const comparison = useMemo(() => (result ? compareWithExpected(batchSamples, result.results) : null), [result, batchSamples]);

  const toggle = (id: string) => setSelected((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  function makePrompt() {
    const ids = CALIBRATION.filter((s) => selected.has(s.id)).map((s) => s.id);
    if (ids.length === 0) return;
    setPrompt(buildExport(ids));
    setBatch(ids);
    setResult(null);
    setProblems(null);
    setReply('');
    setCopyState('idle');
    setCleared(false);
    saveManual({ batch: ids });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt ?? '');
      setCopyState('copied');
    } catch {
      promptRef.current?.select();
      setCopyState('failed');
    }
  }

  function check() {
    const r = parseReply(reply, batchSamples);
    if (!r.ok) { setProblems(r.problems); return; }
    setProblems(null);
    setResult({ results: r.results, unsupported: r.unsupported.length });
    setCleared(false);
    saveManual({ batch, result: { importedAt: new Date().toISOString(), results: r.results } });
  }

  function clear() {
    clearManual();
    setResult(null);
    setProblems(null);
    setReply('');
    setPrompt(null);
    setBatch([]);
    setSelected(new Set());
    setCleared(true);
  }

  return (
    <section aria-labelledby={`${uid}-h`} className="card ai-manual" data-testid="ai-manual-panel">
      <h2 id={`${uid}-h`}>{t.heading}</h2>
      <p>{t.intro}</p>
      <p className="notice">{t.trainingWarning}</p>
      <p className="muted">{t.inventedNote}</p>

      <h3>{t.step1}</h3>
      <p>
        <button type="button" className="btn" onClick={() => setSelected(new Set(CALIBRATION.map((s) => s.id)))}>{t.selectAll}</button>{' '}
        <button type="button" className="btn" onClick={() => setSelected(new Set())}>{t.selectNone}</button>{' '}
        <span>{t.chosen(selected.size, CALIBRATION.length)}</span>
      </p>
      {byModule.map(([module, samples]) => (
        <fieldset key={module}>
          <legend><strong>{module}</strong></legend>
          <ul className="plain">
            {samples.map((s) => (
              <li key={s.id}>
                <label>
                  <input type="checkbox" checked={selected.has(s.id)} onChange={() => toggle(s.id)} />{' '}
                  <code>{s.id}</code> — {t.kind[s.kind]}, {t.langName[s.locale]}
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      ))}
      <p><button type="button" className="btn primary" disabled={selected.size === 0} onClick={makePrompt}>{t.makePrompt}</button></p>

      {prompt !== null && (
        <>
          <h3>{t.step2}</h3>
          <p className="notice">{t.trainingWarning}</p>
          <label htmlFor={`${uid}-prompt`}>{t.promptLabel}</label>
          <textarea id={`${uid}-prompt`} ref={promptRef} readOnly value={prompt} rows={8} />
          <p>
            <button type="button" className="btn primary" onClick={() => void copy()}>{t.copy}</button>{' '}
            <span role="status">{copyState === 'copied' ? t.copied : copyState === 'failed' ? t.copyFailed : ''}</span>
          </p>
        </>
      )}

      <h3>{t.step3}</h3>
      {batch.length === 0 ? (
        <p className="muted">{t.noBatch}</p>
      ) : (
        <>
          <p className="muted">{t.batchNote(batch.length)}</p>
          <label htmlFor={`${uid}-reply`}>{t.replyLabel}</label>
          <textarea id={`${uid}-reply`} value={reply} onChange={(e) => setReply(e.target.value)} rows={8} spellCheck={false} />
          <p><button type="button" className="btn primary" disabled={reply.trim() === ''} onClick={check}>{t.check}</button></p>
        </>
      )}

      {problems && (
        <div role="alert" className="error">
          <p><strong>{t.problemsHeading}</strong></p>
          <ul>
            {problems.slice(0, MAX_PROBLEMS).map((p, i) => <li key={i}>{describe(p, t)}</li>)}
          </ul>
          {problems.length > MAX_PROBLEMS && <p>{t.problemsMore(problems.length - MAX_PROBLEMS)}</p>}
        </div>
      )}

      {result && comparison && (
        <section aria-labelledby={`${uid}-r`}>
          <h3 id={`${uid}-r`}>{t.resultHeading}</h3>
          {comparison.pilot && <p className="notice">{t.pilotNote(comparison.judgments)}</p>}
          <p><strong>{t.overall(comparison.agree, comparison.judgments, pct(comparison.rate))}</strong></p>
          <ul className="plain">
            {comparison.perCriterion.map((c, i) => <li key={i}>{t.perCriterion(i + 1, c.agree, c.total, pct(c.rate))}</li>)}
            <li>{t.kappa(comparison.kappa === null ? t.kappaNone : comparison.kappa.toFixed(2))}</li>
          </ul>
          <p>{t.direction(comparison.aiTooGenerous, comparison.aiTooStrict)}</p>
          {result.unsupported > 0 && <p>{t.unsupportedNote(result.unsupported)}</p>}
          <div className="table-scroll">
            <table>
              <caption>{t.tableCaption}</caption>
              <thead>
                <tr>
                  <th scope="col">{t.colSample}</th>
                  {[1, 2, 3].map((c) => <th key={c} scope="col">{t.colCriterion(c)}</th>)}
                </tr>
              </thead>
              <tbody>
                {batchSamples.map((s) => (
                  <tr key={s.id}>
                    <td><code>{s.id}</code></td>
                    {s.expected.map((e, c) => {
                      const a = result.results[s.id]![c]!.met;
                      return (
                        <td key={c}>
                          {e ? t.met : t.notMet} / {a ? t.met : t.notMet}
                          {e !== a && <> <strong>({t.differs})</strong></>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted">{t.draftNote}</p>
        </section>
      )}

      <p className="muted">{t.savedNote}</p>
      <p>
        <button type="button" className="btn" onClick={clear}>{t.clear}</button>{' '}
        {cleared && <span>{t.cleared}</span>}
      </p>
    </section>
  );
}

function countUnsupported(results: Record<string, Judgment[]>): number {
  return Object.values(results).reduce((n, js) => n + js.filter((j) => j.met && j.evidence === '').length, 0);
}
