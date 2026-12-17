import { useEffect, useId, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLocale, useT } from '../i18n';
import { NotFound } from '../routes/NotFound';
import { usePageMeta } from '../seo/PageMeta';
import { useStudio } from './StudioContext';
import { deleteCopy, emptyWork, loadCopy, OWN_FACTS_MAX, saveCopy, type Work } from './storage';
import { CYCLE_PARTS, FIVE_P, isCyclePart, isP, stepsFor, type GeneralCase, type P, type StepKey, type StudioCase } from './types';
import { DbtModelView, DbtStep, DbtWorkView } from './dbt';
import { EftModelView, EftStep, EftWorkView } from './eft';
import { Box, ExcerptView, None, Piece, Text, type StepProps, type T } from './parts';
import { shortDate, useStudioContent } from './useCases';

/** /practice/studio/:caseId */
export function StudioCasePage() {
  const s = useT();
  const { caseId = '' } = useParams();
  const content = useStudioContent();
  if (content === undefined) return <p role="status" className="muted">{s.common.loading}</p>;
  const c = content.cases.find((x) => x.id === caseId);
  if (!c) return <NotFound />;
  // Keyed by case: a language switch reloads the texts but keeps what the student wrote.
  return <Workshop key={c.id} c={c} t={content.ui} />;
}

/** The self-check of a case: the general one, or the EFT or DBT one. */
const checksFor = (c: StudioCase, t: T): string[] => (c.kind === 'eft' ? t.eft.checks : c.kind === 'dbt' ? t.dbt.checks : t.steps.review.checks);

function Workshop({ c, t }: { c: StudioCase; t: T }) {
  const s = useT();
  const { locale } = useLocale();
  const { storage } = useStudio();
  usePageMeta(`${c.title} · ${t.heading} · ${s.appName}`, undefined);
  const steps = stepsFor(c);
  const [i, setI] = useState(0);
  const [work, setWork] = useState<Work>(() => emptyWork(c));
  const [initialCopy, setInitialCopy] = useState(() => loadCopy(storage, c.id));
  const [hasCopy, setHasCopy] = useState(() => initialCopy !== null);
  const [status, setStatus] = useState('');
  const [riskError, setRiskError] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const riskRefs = useRef<(HTMLTextAreaElement | null)[]>([]);
  const hid = useId();
  const step: StepKey = steps[i]!;

  // Each new step takes focus, so a screen reader hears the step and not the old button.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    headingRef.current?.focus();
  }, [i]);

  const set = <K extends keyof Work>(k: K, v: Work[K]) => setWork((w) => ({ ...w, [k]: v }));
  const go = (n: number) => { setRiskError(false); setI(n); };
  const next = () => {
    if (step === 'risk') {
      const vals = [work.risk.risk, work.risk.protective, work.risk.safety];
      const empty = vals.findIndex((v) => !v.trim());
      if (empty >= 0) { setRiskError(true); riskRefs.current[empty]?.focus(); return; }
    }
    go(Math.min(i + 1, steps.length - 1));
  };

  const save = () => {
    const r = saveCopy(storage, c.id, work);
    if (r === 'saved') { setHasCopy(true); setInitialCopy(null); }
    setStatus(r === 'saved' ? t.saved : r === 'tooBig' ? t.tooBig : t.storageError);
  };
  const remove = () => {
    if (!window.confirm(t.deleteConfirm)) return;
    deleteCopy(storage, c.id);
    setHasCopy(false); setInitialCopy(null);
    setStatus(t.deleted);
  };
  const load = () => {
    if (!initialCopy) return;
    setWork(initialCopy.work);
    setInitialCopy(null);
    setStatus(t.loaded);
  };

  const title = t.steps[step].title;
  return (
    <div className="studio studio-case-page">
      <p className="studio-crumb no-print"><Link to="/practice/studio">{t.backToCases}</Link></p>
      <h1 className="no-print">{c.title}</h1>
      {initialCopy && (
        <div className="notice studio-copy no-print">
          <p>{t.savedOn(shortDate(initialCopy.savedAt, locale))}</p>
          <button type="button" className="btn" onClick={load}>{t.load}</button>
        </div>
      )}
      <div className="studio-progress no-print">
        <p className="muted studio-count">{t.stepOf(i + 1, steps.length)}</p>
        <div className="studio-bar" aria-hidden="true"><span style={{ width: `${((i + 1) / steps.length) * 100}%` }} /></div>
      </div>

      <section className="studio-step no-print" aria-labelledby={hid}>
        <h2 id={hid} ref={headingRef} tabIndex={-1}>{title}</h2>
        <StepBody step={step} c={c} t={t} work={work} set={set} setWork={setWork} setStatus={setStatus} riskError={riskError} riskRefs={riskRefs} />
        <div className="studio-nav">
          {i > 0 && <button type="button" className="btn" onClick={() => go(i - 1)}>{t.back}</button>}
          {i < steps.length - 1 && <button type="button" className="btn primary" onClick={next}>{t.next}</button>}
        </div>
      </section>

      <div className="studio-tools no-print">
        <button type="button" className="btn" onClick={save}>{t.save}</button>
        {hasCopy && <button type="button" className="btn" onClick={remove}>{t.del}</button>}
        <button type="button" className="btn" onClick={() => window.print()}>{t.print}</button>
      </div>
      <p className="muted studio-privacy no-print">{t.privacy}</p>
      <p role="status" className="studio-status no-print">{status}</p>

      {/* Only for paper: the student's own work, to bring to supervision. Hidden on screen and from screen readers there. */}
      <div className="studio-print" aria-hidden="true">
        <h1>{t.printHeading(c.title)}</h1>
        <p>{t.printNote}</p>
        <h2>{c.title}</h2>
        <h3>{t.steps.review.yours}</h3>
        <WorkView c={c} t={t} work={work} />
        <h2>{t.steps.review.checkHeading}</h2>
        <ul>{checksFor(c, t).map((label, k) => <li key={label}>{work.checks[k] ? '☑' : '☐'} {label}</li>)}</ul>
      </div>
    </div>
  );
}

function StepBody(props: StepProps) {
  const { step, c, t, work, set } = props;
  switch (step) {
    case 'file': {
      const f = t.steps.file;
      return (
        <>
          <p>{f.intro}</p>
          <h3>{f.intake}</h3>
          {c.file.intake.map((p) => <p key={p}>{p}</p>)}
          <h3>{f.excerpts}</h3>
          {c.file.excerpts.map((ex) => <ExcerptView key={ex.label} ex={ex} />)}
          <h3>{f.measure}</h3>
          <div className="studio-measure">
            <p className="studio-measure-name">{c.file.measure.name}</p>
            <p className="studio-measure-score">{c.file.measure.score}</p>
            <p className="muted">{c.file.measure.note}</p>
          </div>
          {c.evidence && (
            <div className="studio-why studio-case-evidence">
              <h3>{t.evidenceHeading}</h3>
              <p>{c.evidence.text}</p>
              <ol className="studio-refs">
                {c.evidence.refs.map((r) => <li key={r.text}>{r.text}{r.verify && <span className="muted"> {t.evidenceVerify}</span>}</li>)}
              </ol>
            </div>
          )}
        </>
      );
    }
    case 'problems': {
      const f = t.steps.problems;
      return (
        <>
          <p>{f.intro}</p>
          <p className="muted studio-hint">{f.hint}</p>
          {work.problems.map((v, k) => (
            <Box key={k} rows={2} label={f.label(k + 1)} value={v} onChange={(x) => set('problems', work.problems.map((p, j) => (j === k ? x : p)))} />
          ))}
        </>
      );
    }
    case 'risk': return <RiskStep {...props} />;
    case 'sharing': {
      const f = t.steps.sharing;
      return (
        <>
          <p>{c.kind === 'eft' ? t.eft.sharingIntro : f.intro}</p>
          <Box label={f.label} value={work.opening} onChange={(v) => set('opening', v)} />
          {c.kind === 'general' && <p><Link to="/s/foundations/m/formulation">{f.skillLink}</Link></p>}
        </>
      );
    }
    case 'newinfo': {
      const f = t.steps.newinfo;
      const labels = c.kind === 'eft' ? { line: t.eft.newinfoLine, goal: t.eft.newinfoGoal } : c.kind === 'dbt' ? { line: t.dbt.newinfoLine, goal: t.dbt.newinfoGoal } : { line: f.line, goal: f.goal };
      const mine = c.kind === 'eft' ? { h: t.eft.yourCore, text: work.eft.core } : c.kind === 'general' ? { h: f.yourLoop, text: work.mechanism } : null;
      return (
        <>
          <p>{f.intro}</p>
          <ExcerptView ex={c.newInfo} />
          {mine && mine.text.trim() && (
            <>
              <p className="warmup-yours-h">{mine.h}</p>
              <p className="warmup-yours">{mine.text}</p>
            </>
          )}
          <Box label={labels.line} value={work.revisedLine} onChange={(v) => set('revisedLine', v)} />
          <Box label={labels.goal} value={work.revisedGoal} onChange={(v) => set('revisedGoal', v)} />
        </>
      );
    }
    case 'review': return <ReviewStep {...props} />;
    default:
      if (c.kind === 'eft') return <EftStep {...props} c={c} />;
      if (c.kind === 'dbt') return <DbtStep {...props} c={c} />;
      return <GeneralStep {...props} c={c} />;
  }
}

/** The general cases' own steps: 5P grid, maintenance cycle, culture, treatment plan. */
function GeneralStep(props: StepProps<GeneralCase>) {
  const { step, t, work, set } = props;
  switch (step) {
    case 'fivep': return <FivePStep {...props} />;
    case 'mechanism': {
      const f = t.steps.mechanism;
      return (
        <>
          <p>{f.intro}</p>
          <Box label={f.cycle} value={work.mechanism} onChange={(v) => set('mechanism', v)} />
          <Box label={f.disconfirm} hint={f.disconfirmHint} value={work.disconfirm} onChange={(v) => set('disconfirm', v)} />
        </>
      );
    }
    case 'culture': {
      const f = t.steps.culture;
      return (
        <>
          <p>{f.intro}</p>
          <Box rows={2} label={f.culture} value={work.culture} onChange={(v) => set('culture', v)} />
          <Box label={f.effect} value={work.cultureEffect} onChange={(v) => set('cultureEffect', v)} />
        </>
      );
    }
    case 'plan': return <PlanStep {...props} />;
    default: return null;
  }
}

function RiskStep({ c, t, work, set, riskError, riskRefs }: StepProps) {
  const f = t.steps.risk;
  const fields = ['risk', 'protective', 'safety'] as const;
  return (
    <>
      <p>{f.intro}</p>
      {c.risk && <p>{c.risk.intro}</p>}
      <p className="notice studio-supervisor">{f.supervisor}</p>
      {fields.map((k, n) => (
        <Box key={k} label={f[k]} value={work.risk[k]} inputRef={(el) => { riskRefs.current[n] = el; }}
          onChange={(v) => set('risk', { ...work.risk, [k]: v })} />
      ))}
      {riskError && <p role="alert" className="error">{f.missing}</p>}
    </>
  );
}

function FivePStep({ c, t, work, setWork, setStatus }: StepProps<GeneralCase>) {
  const f = t.steps.fivep;
  const gridId = useId();
  const addId = useId();
  const [text, setText] = useState('');
  const [p, setP] = useState<P>('presenting');
  const add = () => {
    const v = text.trim();
    if (!v || work.own.length >= OWN_FACTS_MAX) return;
    setWork((w) => ({ ...w, own: [...w.own, { text: v.slice(0, 300), p }] }));
    setText('');
    setStatus(f.added(t.p[p].label));
  };
  return (
    <>
      <p>{f.intro}</p>
      <dl className="studio-p-key">
        {FIVE_P.map((k) => <div key={k}><dt>{t.p[k].label}</dt><dd>{t.p[k].hint}</dd></div>)}
      </dl>
      <ul className="studio-facts">
        {c.facts.map((fact) => (
          <li key={fact.id} className="studio-fact">
            <p id={`${gridId}-${fact.id}`} className="studio-fact-text">{fact.text}</p>
            <div role="radiogroup" aria-labelledby={`${gridId}-${fact.id}`} className="studio-chips">
              {FIVE_P.map((k) => (
                <label key={k} className="studio-chip">
                  <input type="radio" name={`${gridId}-${fact.id}`} value={k} checked={work.sort[fact.id] === k}
                    onChange={() => setWork((w) => ({ ...w, sort: { ...w.sort, [fact.id]: k } }))} />
                  {t.p[k].label}
                </label>
              ))}
            </div>
          </li>
        ))}
      </ul>

      <h3>{f.addHeading}</h3>
      <div className="studio-add">
        <div className="field">
          <label htmlFor={`${addId}-t`}>{f.addLabel}</label>
          <input id={`${addId}-t`} type="text" maxLength={300} value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        </div>
        <div className="field">
          <label htmlFor={`${addId}-p`}>{f.addP}</label>
          <select id={`${addId}-p`} value={p} onChange={(e) => { if (isP(e.target.value)) setP(e.target.value); }}>
            {FIVE_P.map((k) => <option key={k} value={k}>{t.p[k].label}</option>)}
          </select>
        </div>
        <button type="button" className="btn" onClick={add}>{f.add}</button>
      </div>

      <section className="studio-grid" aria-labelledby={`${gridId}-g`} aria-live="polite">
        <h3 id={`${gridId}-g`}>{f.gridHeading}</h3>
        <div className="studio-grid-cols">
          {FIVE_P.map((k) => {
            const given = c.facts.filter((fact) => work.sort[fact.id] === k);
            const own = work.own.map((o, n) => ({ ...o, n })).filter((o) => o.p === k);
            return (
              <div key={k} className={`studio-col studio-col-${k}`}>
                <h4 id={`${gridId}-${k}`}>{t.p[k].label}</h4>
                {given.length + own.length === 0 ? <p className="muted">{f.empty}</p> : (
                  <ul aria-labelledby={`${gridId}-${k}`}>
                    {given.map((fact) => <li key={fact.id}>{fact.text}</li>)}
                    {own.map((o) => (
                      <li key={`own-${o.n}`} className="studio-own">
                        <span>{o.text} <span className="muted">({f.yours})</span></span>
                        <button type="button" className="btn studio-remove"
                          onClick={() => setWork((w) => ({ ...w, own: w.own.filter((_, j) => j !== o.n) }))}>
                          <span aria-hidden="true">×</span><span className="visually-hidden">{f.remove(o.text)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}

function PlanStep({ t, work, set }: StepProps<GeneralCase>) {
  const f = t.steps.plan;
  const id = useId();
  const setGoal = (k: number, patch: Partial<Work['goals'][number]>) => set('goals', work.goals.map((g, j) => (j === k ? { ...g, ...patch } : g)));
  return (
    <>
      <p>{f.intro}</p>
      {work.goals.map((g, k) => {
        const prefix = <span className="visually-hidden">{f.goal(k + 1)}: </span>;
        return (
          <fieldset key={k} className="studio-goal">
            <legend>{f.goal(k + 1)}{k === 2 && <span className="muted"> {f.optional}</span>}</legend>
            <Box rows={2} label={<>{prefix}{f.goalText}</>} value={g.text} onChange={(v) => setGoal(k, { text: v })} />
            <div className="field">
              <label htmlFor={`${id}-${k}-p`}>{prefix}{f.part}</label>
              <select id={`${id}-${k}-p`} value={g.part} onChange={(e) => setGoal(k, { part: isCyclePart(e.target.value) ? e.target.value : '' })}>
                <option value="">{f.partChoose}</option>
                {CYCLE_PARTS.map((part) => <option key={part} value={part}>{t.parts[part]}</option>)}
              </select>
            </div>
            <Box rows={2} label={<>{prefix}{f.intervention}</>} value={g.intervention} onChange={(v) => setGoal(k, { intervention: v })} />
            <Box rows={2} label={<>{prefix}{f.rationale}</>} value={g.rationale} onChange={(v) => setGoal(k, { rationale: v })} />
          </fieldset>
        );
      })}
      <h3>{f.measureHeading}</h3>
      <Box rows={2} label={f.measure} value={work.measure} onChange={(v) => set('measure', v)} />
      <Box rows={2} label={f.behaviour} value={work.behaviour} onChange={(v) => set('behaviour', v)} />
      <Box rows={1} label={f.review} hint={f.reviewHint} value={work.review} onChange={(v) => set('review', v)} />
    </>
  );
}

/** The student's own work, used beside the model and on paper. */
function WorkView({ c, t, work }: { c: StudioCase; t: T; work: Work }) {
  if (c.kind === 'eft') return <EftWorkView c={c} t={t} work={work} />;
  if (c.kind === 'dbt') return <DbtWorkView c={c} t={t} work={work} />;
  return <GeneralWorkView c={c} t={t} work={work} />;
}

function GeneralWorkView({ c, t, work }: { c: GeneralCase; t: T; work: Work }) {
  const m = t.model;
  const problems = work.problems.filter((p) => p.trim());
  const goals = work.goals.filter((g) => g.text.trim() || g.intervention.trim() || g.rationale.trim() || g.part);
  return (
    <>
      <h4>{m.problems}</h4>
      {problems.length ? <ul>{problems.map((p, k) => <li key={k} className="studio-answer">{p}</li>)}</ul> : <None t={t} />}
      {c.risk && (
        <>
          <h4>{m.risk}</h4>
          <Piece sub label={t.steps.risk.risk} text={work.risk.risk} t={t} />
          <Piece sub label={t.steps.risk.protective} text={work.risk.protective} t={t} />
          <Piece sub label={t.steps.risk.safety} text={work.risk.safety} t={t} />
        </>
      )}
      <h4>{m.fivep}</h4>
      <dl className="studio-dl">
        {FIVE_P.map((k) => {
          const items = [...c.facts.filter((f) => work.sort[f.id] === k).map((f) => f.text), ...work.own.filter((o) => o.p === k).map((o) => o.text)];
          return <div key={k}><dt>{t.p[k].label}</dt><dd>{items.length ? <ul>{items.map((x, n) => <li key={n}>{x}</li>)}</ul> : <span className="muted">{t.steps.review.noAnswer}</span>}</dd></div>;
        })}
      </dl>
      <Piece label={m.mechanism} text={work.mechanism} t={t} />
      <Piece label={m.disconfirm} text={work.disconfirm} t={t} />
      <Piece label={m.culture} text={work.culture} t={t} />
      <Piece label={m.cultureEffect} text={work.cultureEffect} t={t} />
      <h4>{m.opening}</h4>
      {work.opening.trim() ? <blockquote className="warmup-reply"><p>{work.opening}</p></blockquote> : <None t={t} />}
      <h4>{m.plan}</h4>
      {goals.length ? (
        <ol className="studio-goals">
          {goals.map((g, k) => (
            <li key={k}>
              <p className="studio-answer">{g.text.trim() || t.steps.review.noAnswer}</p>
              <p className="muted">{m.part}: {g.part ? t.parts[g.part] : t.steps.review.noAnswer}</p>
              {g.intervention.trim() && <p>{m.intervention}: {g.intervention}</p>}
              {g.rationale.trim() && <p>{m.rationale}: {g.rationale}</p>}
            </li>
          ))}
        </ol>
      ) : <None t={t} />}
      <Piece sub label={m.measure} text={work.measure} t={t} />
      <Piece sub label={m.behaviour} text={work.behaviour} t={t} />
      <Piece sub label={m.review} text={work.review} t={t} />
      <Piece label={m.revisedLine} text={work.revisedLine} t={t} />
      <Piece label={m.revisedGoal} text={work.revisedGoal} t={t} />
    </>
  );
}

function ModelView({ c, t, work }: { c: StudioCase; t: T; work: Work }) {
  if (c.kind === 'eft') return <EftModelView c={c} t={t} work={work} />;
  if (c.kind === 'dbt') return <DbtModelView c={c} t={t} work={work} />;
  return <GeneralModelView c={c} t={t} work={work} />;
}

function GeneralModelView({ c, t, work }: { c: GeneralCase; t: T; work: Work }) {
  const m = t.model;
  const x = c.model;
  return (
    <>
      <p className="studio-model-note">{t.steps.review.modelNote}</p>
      <h4>{m.problems}</h4>
      <ul>{x.problems.map((p) => <li key={p}>{p}</li>)}</ul>
      {c.risk && (
        <>
          <h4>{m.risk}</h4>
          <h5>{t.steps.risk.risk}</h5>
          <ul>{c.risk.model.risk.map((r) => <li key={r}>{r}</li>)}</ul>
          <h5>{t.steps.risk.protective}</h5>
          <ul>{c.risk.model.protective.map((r) => <li key={r}>{r}</li>)}</ul>
          <h5>{t.steps.risk.safety}</h5>
          <ul>{c.risk.model.safety.map((r) => <li key={r}>{r}</li>)}</ul>
          <h5>{m.consult}</h5>
          <p className="notice studio-consult">{c.risk.model.consult}</p>
        </>
      )}
      <h4>{m.fivep}</h4>
      <dl className="studio-dl">
        {FIVE_P.map((k) => (
          <div key={k}>
            <dt>{t.p[k].label}</dt>
            <dd><ul>{c.facts.filter((f) => f.p === k).map((f) => {
              const mine = work.sort[f.id];
              return (
                <li key={f.id}>
                  {f.text}
                  {mine && mine !== k && <span className="studio-diff"> ({t.steps.review.sortDiff(t.p[mine].label)})</span>}
                  {f.note && <span className="muted studio-fact-note"> {f.note}</span>}
                </li>
              );
            })}</ul></dd>
          </div>
        ))}
      </dl>
      <Text h={m.mechanism}>{x.mechanism}</Text>
      <Text h={m.disconfirm}>{x.disconfirm}</Text>
      <Text h={m.culture}>{x.culture}</Text>
      <Text h={m.cultureEffect}>{x.cultureEffect}</Text>
      <h4>{m.opening}</h4>
      <blockquote className="warmup-reply"><p>{x.opening}</p></blockquote>
      <h4>{m.plan}</h4>
      <ol className="studio-goals">
        {x.goals.map((g) => (
          <li key={g.goal}>
            <p>{g.goal}</p>
            <p className="muted">{m.part}: {t.parts[g.part]}</p>
            <p>{m.intervention}: {g.intervention}</p>
            <p>{m.rationale}: {g.rationale}</p>
          </li>
        ))}
      </ol>
      <Text sub h={m.measure}>{x.measure}</Text>
      <Text sub h={m.behaviour}>{x.behaviour}</Text>
      <Text sub h={m.review}>{x.review}</Text>
      <Text h={m.revisedLine}>{x.revisedLine}</Text>
      <Text h={m.revisedGoal}>{x.revisedGoal}</Text>
    </>
  );
}

function ReviewStep({ c, t, work, setWork }: StepProps) {
  const f = t.steps.review;
  const checks = checksFor(c, t);
  const id = useId();
  return (
    <>
      <p>{f.intro}</p>
      <div className="studio-compare">
        <section className="studio-yours" aria-labelledby={`${id}-y`}>
          <h3 id={`${id}-y`} className="studio-col-h">{f.yours}</h3>
          <WorkView c={c} t={t} work={work} />
        </section>
        <section className="studio-model" aria-labelledby={`${id}-m`}>
          <h3 id={`${id}-m`} className="studio-col-h">{f.model}</h3>
          <ModelView c={c} t={t} work={work} />
        </section>
      </div>
      <fieldset className="studio-checks">
        <legend>{f.checkHeading}</legend>
        <p className="muted">{f.checkNote}</p>
        {checks.map((label, k) => (
          <label key={label} className="check">
            <input type="checkbox" checked={work.checks[k] === true}
              onChange={(e) => setWork((w) => { const next = checks.map((_, j) => w.checks[j] === true); next[k] = e.target.checked; return { ...w, checks: next }; })} />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      <p><Link to="/practice/studio">{f.againLink}</Link></p>
    </>
  );
}
