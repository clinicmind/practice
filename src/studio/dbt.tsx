import { useEffect, useId, useRef, useState } from 'react';
import { CHAIN_PARTS, DBT_LEVELS, DBT_SKILLS, type ChainPart, type DbtCase, type DbtLevel } from './types';
import type { DbtWork, Work } from './storage';
import { Box, ChoiceSort, Choose, None, Piece, SortModel, SortView, Text, type StepProps, type T } from './parts';

/** The student's chain order, or the order first shown if theirs is missing or no longer fits the case. */
export function chainOrder(c: DbtCase, work: Work): string[] {
  const ids = c.chain.map((x) => x.id);
  const mine = work.dbt.order;
  const fits = mine.length === ids.length && ids.every((id) => mine.includes(id));
  return fits ? mine : c.chainStart;
}

/** The DBT case's own steps (Linehan, 1993, 2015; Rizvi, 2019): biosocial account, hierarchy, chain, solutions, commitment. */
export function DbtStep(props: StepProps<DbtCase>) {
  const { step, c, t, work, setWork } = props;
  const d = work.dbt;
  const setDbt = (patch: Partial<DbtWork>) => setWork((w) => ({ ...w, dbt: { ...w.dbt, ...patch } }));
  switch (step) {
    case 'biosocial': {
      const f = t.steps.biosocial;
      return (
        <>
          <p>{f.intro}</p>
          <Box rows={2} label={f.sensitivity} value={d.sensitivity} onChange={(v) => setDbt({ sensitivity: v })} />
          <Box rows={2} label={f.environment} value={d.environment} onChange={(v) => setDbt({ environment: v })} />
          <Box rows={2} label={f.learned} value={d.learned} onChange={(v) => setDbt({ learned: v })} />
          <Box label={f.opening} hint={f.openingHint} value={work.opening} onChange={(v) => setWork((w) => ({ ...w, opening: v }))} />
        </>
      );
    }
    case 'targets': {
      const f = t.steps.targets;
      return (
        <>
          <p>{f.intro}</p>
          <ChoiceSort items={c.targets} options={DBT_LEVELS} labelOf={(k) => t.levels[k].label} hintOf={(k) => t.levels[k].hint}
            value={d.targets} gridHeading={f.gridHeading} empty={f.empty}
            onChoose={(id, k: DbtLevel) => setWork((w) => ({ ...w, dbt: { ...w.dbt, targets: { ...w.dbt.targets, [id]: k } } }))} />
          <Box label={f.first} hint={f.firstHint} value={d.first} onChange={(v) => setDbt({ first: v })} />
        </>
      );
    }
    case 'chain': return <ChainStep {...props} />;
    case 'solutions': {
      const f = t.steps.solutions;
      const order = chainOrder(c, work);
      const textOf = (id: string) => c.chain.find((x) => x.id === id)?.text ?? '';
      const setSol = (k: number, patch: Partial<DbtWork['solutions'][number]>) => setDbt({ solutions: d.solutions.map((x, j) => (j === k ? { ...x, ...patch } : x)) });
      return (
        <>
          <p>{f.intro}</p>
          {d.solutions.map((x, k) => {
            const name = (label: string) => `${f.entry(k + 1)}: ${label}`;
            return (
              <fieldset key={k} className="studio-goal">
                <legend>{f.entry(k + 1)}{k === 2 && <span className="muted"> {f.optional}</span>}</legend>
                <Choose label={f.link} ariaLabel={name(f.link)} value={x.link} options={order} choose={f.linkChoose}
                  labelOf={textOf} onChange={(v) => setSol(k, { link: v })} />
                <Choose label={f.skill} ariaLabel={name(f.skill)} value={x.skill} options={DBT_SKILLS} choose={f.skillChoose}
                  labelOf={(o) => t.dbtSkills[o]} onChange={(v) => setSol(k, { skill: v })} />
                <Box rows={2} label={f.what} ariaLabel={name(f.what)} value={x.what} onChange={(v) => setSol(k, { what: v })} />
                <Box rows={2} label={f.why} ariaLabel={name(f.why)} value={x.why} onChange={(v) => setSol(k, { why: v })} />
              </fieldset>
            );
          })}
        </>
      );
    }
    case 'commitment': {
      const f = t.steps.commitment;
      return (
        <>
          <p>{f.intro}</p>
          <Box rows={2} label={f.reason} value={d.reason} onChange={(v) => setDbt({ reason: v })} />
          <Box rows={2} label={f.step} value={d.step} onChange={(v) => setDbt({ step: v })} />
          <Box label={f.say} hint={f.sayHint} value={d.say} onChange={(v) => setDbt({ say: v })} />
        </>
      );
    }
    default:
      return null;
  }
}

/**
 * Put the chain in order with move-up and move-down buttons (no dragging), and choose each link's part. The moved
 * link keeps keyboard focus (on its other button when it reaches an end), and the new place is announced.
 */
function ChainStep({ c, t, work, setWork, setStatus }: StepProps<DbtCase>) {
  const f = t.steps.chain;
  const gid = useId();
  const order = chainOrder(c, work);
  const buttons = useRef(new Map<string, HTMLButtonElement | null>());
  const [focusNext, setFocusNext] = useState<{ id: string; dir: 'up' | 'down' } | null>(null);
  useEffect(() => {
    if (!focusNext) return;
    const { id, dir } = focusNext;
    const want = buttons.current.get(`${id}-${dir}`);
    const other = buttons.current.get(`${id}-${dir === 'up' ? 'down' : 'up'}`);
    (want && !want.disabled ? want : other)?.focus();
    setFocusNext(null);
  }, [focusNext]);

  const textOf = (id: string) => c.chain.find((x) => x.id === id)!.text;
  const move = (id: string, dir: 'up' | 'down') => {
    const from = order.indexOf(id);
    const to = dir === 'up' ? from - 1 : from + 1;
    if (to < 0 || to >= order.length) return;
    const next = [...order];
    [next[from], next[to]] = [next[to]!, next[from]!];
    setWork((w) => ({ ...w, dbt: { ...w.dbt, order: next } }));
    setStatus(f.moved(textOf(id), to + 1, order.length));
    setFocusNext({ id, dir });
  };
  const setPart = (id: string, part: ChainPart) => setWork((w) => ({ ...w, dbt: { ...w.dbt, parts: { ...w.dbt.parts, [id]: part } } }));

  return (
    <>
      <p>{f.intro}</p>
      <dl className="studio-p-key">
        {CHAIN_PARTS.map((k) => <div key={k}><dt>{t.chainParts[k].label}</dt><dd>{t.chainParts[k].hint}</dd></div>)}
      </dl>
      <h3 id={`${gid}-h`}>{f.orderHeading}</h3>
      <ol className="studio-chain" aria-labelledby={`${gid}-h`}>
        {order.map((id, n) => {
          const text = textOf(id);
          return (
            <li key={id} className="studio-fact studio-link">
              <div className="studio-link-row">
                <span className="studio-link-n" aria-hidden="true">{n + 1}.</span>
                <p id={`${gid}-${id}`} className="studio-fact-text studio-link-text">{text}</p>
                <div className="studio-move">
                  <button type="button" className="btn studio-move-btn" aria-label={f.up(text)} disabled={n === 0}
                    ref={(el) => { buttons.current.set(`${id}-up`, el); }} onClick={() => move(id, 'up')}>
                    <span aria-hidden="true">↑</span>
                  </button>
                  <button type="button" className="btn studio-move-btn" aria-label={f.down(text)} disabled={n === order.length - 1}
                    ref={(el) => { buttons.current.set(`${id}-down`, el); }} onClick={() => move(id, 'down')}>
                    <span aria-hidden="true">↓</span>
                  </button>
                </div>
              </div>
              <div role="radiogroup" aria-labelledby={`${gid}-${id}`} className="studio-chips">
                {CHAIN_PARTS.map((k) => (
                  <label key={k} className="studio-chip">
                    <input type="radio" name={`${gid}-${id}`} value={k} checked={work.dbt.parts[id] === k} onChange={() => setPart(id, k)} />
                    {t.chainParts[k].label}
                  </label>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
      <Box label={f.missing} hint={f.missingHint} value={work.dbt.missing} onChange={(v) => setWork((w) => ({ ...w, dbt: { ...w.dbt, missing: v } }))} />
    </>
  );
}

/** J's work as the student wrote it, beside the model and on paper. */
export function DbtWorkView({ c, t, work }: { c: DbtCase; t: T; work: Work }) {
  const m = t.dbt.model;
  const d = work.dbt;
  const textOf = (id: string) => c.chain.find((x) => x.id === id)?.text ?? '';
  const solutions = d.solutions.filter((x) => x.link || x.skill || x.what.trim() || x.why.trim());
  return (
    <>
      <h4>{m.risk}</h4>
      <Piece sub label={t.steps.risk.risk} text={work.risk.risk} t={t} />
      <Piece sub label={t.steps.risk.protective} text={work.risk.protective} t={t} />
      <Piece sub label={t.steps.risk.safety} text={work.risk.safety} t={t} />
      <h4>{m.biosocial}</h4>
      <Piece sub label={m.sensitivity} text={d.sensitivity} t={t} />
      <Piece sub label={m.environment} text={d.environment} t={t} />
      <Piece sub label={m.learned} text={d.learned} t={t} />
      <h5>{m.opening}</h5>
      {work.opening.trim() ? <blockquote className="warmup-reply"><p>{work.opening}</p></blockquote> : <None t={t} />}
      <h4>{m.targets}</h4>
      <SortView items={c.targets} options={DBT_LEVELS} labelOf={(k) => t.levels[k].label} value={d.targets} t={t} />
      <Piece sub label={m.first} text={d.first} t={t} />
      <h4>{m.chain}</h4>
      <ol className="studio-goals">
        {chainOrder(c, work).map((id) => (
          <li key={id}>
            <span className="studio-link-text">{textOf(id)}</span>
            <span className="muted"> ({d.parts[id] ? t.chainParts[d.parts[id]!].label : t.steps.review.noAnswer})</span>
          </li>
        ))}
      </ol>
      <Piece sub label={m.missing} text={d.missing} t={t} />
      <h4>{m.solutions}</h4>
      {solutions.length ? (
        <ol className="studio-goals">
          {solutions.map((x, k) => (
            <li key={k}>
              <p>{m.link}: {x.link ? textOf(x.link) : t.steps.review.noAnswer}</p>
              <p className="muted">{m.skill}: {x.skill ? t.dbtSkills[x.skill] : t.steps.review.noAnswer}</p>
              {x.what.trim() && <p className="studio-answer">{x.what}</p>}
              {x.why.trim() && <p>{m.why}: {x.why}</p>}
            </li>
          ))}
        </ol>
      ) : <None t={t} />}
      <h4>{m.commitment}</h4>
      <Piece sub label={m.reason} text={d.reason} t={t} />
      <Piece sub label={m.step} text={d.step} t={t} />
      <Piece sub label={m.say} text={d.say} t={t} />
      <Piece label={m.revisedLine} text={work.revisedLine} t={t} />
      <Piece label={m.revisedGoal} text={work.revisedGoal} t={t} />
    </>
  );
}

export function DbtModelView({ c, t, work }: { c: DbtCase; t: T; work: Work }) {
  const m = t.dbt.model;
  const x = c.model;
  const id = useId();
  const textOf = (link: string) => c.chain.find((y) => y.id === link)?.text ?? '';
  return (
    <>
      <p className="studio-model-note">{t.steps.review.modelNote}</p>
      <h4>{m.risk}</h4>
      <h5>{t.steps.risk.risk}</h5>
      <ul>{c.risk.model.risk.map((r) => <li key={r}>{r}</li>)}</ul>
      <h5>{t.steps.risk.protective}</h5>
      <ul>{c.risk.model.protective.map((r) => <li key={r}>{r}</li>)}</ul>
      <h5>{t.steps.risk.safety}</h5>
      <ul>{c.risk.model.safety.map((r) => <li key={r}>{r}</li>)}</ul>
      <h5>{m.consult}</h5>
      <p className="notice studio-consult">{c.risk.model.consult}</p>
      <h4>{m.biosocial}</h4>
      <Text sub h={m.sensitivity}>{x.sensitivity}</Text>
      <Text sub h={m.environment}>{x.environment}</Text>
      <Text sub h={m.learned}>{x.learned}</Text>
      <h5>{m.opening}</h5>
      <blockquote className="warmup-reply"><p>{x.opening}</p></blockquote>
      <h4>{m.targets}</h4>
      <SortModel items={c.targets} options={DBT_LEVELS} labelOf={(k) => t.levels[k].label} model={(i) => c.targets.find((y) => y.id === i.id)!.level} value={work.dbt.targets} t={t} />
      <Text sub h={m.first}>{x.first}</Text>
      <h4 id={`${id}-chain`}>{m.chain}</h4>
      <ol className="studio-goals" aria-labelledby={`${id}-chain`}>
        {c.chain.map((link) => {
          const mine = work.dbt.parts[link.id];
          return (
            <li key={link.id}>
              <span className="studio-link-text">{link.text}</span>
              <span className="muted"> ({t.chainParts[link.part].label})</span>
              {mine && mine !== link.part && <span className="studio-diff"> ({t.steps.review.sortDiff(t.chainParts[mine].label)})</span>}
              {link.note && <span className="muted studio-fact-note"> {link.note}</span>}
            </li>
          );
        })}
      </ol>
      <Text sub h={m.missing}>{x.missing}</Text>
      <h4>{m.solutions}</h4>
      <ol className="studio-goals">
        {x.solutions.map((s) => (
          <li key={s.link}>
            <p>{m.link}: {textOf(s.link)}</p>
            <p className="muted">{m.skill}: {t.dbtSkills[s.skill]}</p>
            <p>{s.what}</p>
            <p>{m.why}: {s.why}</p>
          </li>
        ))}
      </ol>
      <h4>{m.commitment}</h4>
      <Text sub h={m.reason}>{x.reason}</Text>
      <Text sub h={m.step}>{x.step}</Text>
      <Text sub h={m.say}>{x.say}</Text>
      <Text h={m.revisedLine}>{x.revisedLine}</Text>
      <Text h={m.revisedGoal}>{x.revisedGoal}</Text>
    </>
  );
}
