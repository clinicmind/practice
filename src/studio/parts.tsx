import { useId, type ReactNode } from 'react';
import type { StudioUi } from './content/en';
import type { Work } from './storage';
import type { Excerpt, StepKey, StudioCase } from './types';

/** Pieces shared by the general, EFT and DBT steps of the studio. */
export type T = StudioUi;

export interface StepProps<C extends StudioCase = StudioCase> {
  step: StepKey; c: C; t: T; work: Work;
  set: <K extends keyof Work>(k: K, v: Work[K]) => void;
  setWork: (f: (w: Work) => Work) => void;
  setStatus: (s: string) => void;
  riskError: boolean;
  riskRefs: React.MutableRefObject<(HTMLTextAreaElement | null)[]>;
}

export function ExcerptView({ ex }: { ex: Excerpt }) {
  return (
    <figure className="warmup-scene studio-excerpt">
      <figcaption className="warmup-scene-h">{ex.label}</figcaption>
      {ex.lines.map((l) => (
        <p key={l.text} className={l.kind === 'cue' ? 'warmup-cue' : l.kind === 'therapist' ? 'warmup-speech studio-therapist' : 'warmup-speech'}>{l.text}</p>
      ))}
    </figure>
  );
}

/**
 * A labelled box. `hint` goes in aria-describedby. `ariaLabel` names the box when the visible label needs a prefix
 * (for example "Task 1: The task"): an aria-label, not a visually hidden span, so the name has no stray spaces.
 */
export function Box({ label, value, onChange, hint, rows = 3, inputRef, ariaLabel }: {
  label: ReactNode; value: string; onChange: (v: string) => void; hint?: string; rows?: number;
  inputRef?: (el: HTMLTextAreaElement | null) => void; ariaLabel?: string;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint && <p id={`${id}-h`} className="muted studio-hint">{hint}</p>}
      <textarea id={id} ref={inputRef} rows={rows} maxLength={1500} value={value} aria-label={ariaLabel}
        aria-describedby={hint ? `${id}-h` : undefined} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/** A labelled dropdown with a "Choose…" first option. */
export function Choose<K extends string>({ label, ariaLabel, value, options, choose, labelOf, onChange }: {
  label: string; ariaLabel?: string; value: K | ''; options: readonly K[]; choose: string; labelOf: (k: K) => string; onChange: (v: K | '') => void;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} aria-label={ariaLabel}
        onChange={(e) => onChange((options as readonly string[]).includes(e.target.value) ? (e.target.value as K) : '')}>
        <option value="">{choose}</option>
        {options.map((k) => <option key={k} value={k}>{labelOf(k)}</option>)}
      </select>
    </div>
  );
}

/** One labelled piece of an answer; "(not written)" when empty. */
export function Piece({ label, text, t, sub = false }: { label: string; text: string; t: T; sub?: boolean }) {
  const H = sub ? 'h5' : 'h4';
  return (
    <>
      <H>{label}</H>
      {text.trim() ? <p className="studio-answer">{text}</p> : <p className="muted">{t.steps.review.noAnswer}</p>}
    </>
  );
}

export const None = ({ t }: { t: T }) => <p className="muted">{t.steps.review.noAnswer}</p>;

export function Text({ h, sub = false, children }: { h: string; sub?: boolean; children: string }) {
  const H = sub ? 'h5' : 'h4';
  return <><H>{h}</H><p>{children}</p></>;
}

/**
 * Sort items into categories by tapping one choice per item: a radio group per item (arrow keys move within it),
 * no dragging. Below, a grid with one column per category that follows the choices.
 */
export function ChoiceSort<K extends string>({ items, options, labelOf, hintOf, value, onChoose, gridHeading, empty }: {
  items: { id: string; text: string }[]; options: readonly K[]; labelOf: (k: K) => string; hintOf: (k: K) => string;
  value: Record<string, K>; onChoose: (id: string, k: K) => void; gridHeading: string; empty: string;
}) {
  const gid = useId();
  return (
    <>
      <dl className="studio-p-key">
        {options.map((k) => <div key={k}><dt>{labelOf(k)}</dt><dd>{hintOf(k)}</dd></div>)}
      </dl>
      <ul className="studio-facts">
        {items.map((item) => (
          <li key={item.id} className="studio-fact">
            <p id={`${gid}-${item.id}`} className="studio-fact-text">{item.text}</p>
            <div role="radiogroup" aria-labelledby={`${gid}-${item.id}`} className="studio-chips">
              {options.map((k) => (
                <label key={k} className="studio-chip">
                  <input type="radio" name={`${gid}-${item.id}`} value={k} checked={value[item.id] === k} onChange={() => onChoose(item.id, k)} />
                  {labelOf(k)}
                </label>
              ))}
            </div>
          </li>
        ))}
      </ul>
      <section className="studio-grid" aria-labelledby={`${gid}-g`} aria-live="polite">
        <h3 id={`${gid}-g`}>{gridHeading}</h3>
        <div className="studio-grid-cols">
          {options.map((k) => {
            const given = items.filter((item) => value[item.id] === k);
            return (
              <div key={k} className="studio-col">
                <h4 id={`${gid}-${k}`}>{labelOf(k)}</h4>
                {given.length === 0 ? <p className="muted">{empty}</p> : (
                  <ul aria-labelledby={`${gid}-${k}`}>{given.map((item) => <li key={item.id}>{item.text}</li>)}</ul>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}

/** The student's sort, by category, for "your work" and paper. */
export function SortView<K extends string>({ items, options, labelOf, value, t }: {
  items: { id: string; text: string }[]; options: readonly K[]; labelOf: (k: K) => string; value: Record<string, K>; t: T;
}) {
  return (
    <dl className="studio-dl">
      {options.map((k) => {
        const mine = items.filter((item) => value[item.id] === k);
        return <div key={k}><dt>{labelOf(k)}</dt><dd>{mine.length ? <ul>{mine.map((x) => <li key={x.id}>{x.text}</li>)}</ul> : <span className="muted">{t.steps.review.noAnswer}</span>}</dd></div>;
      })}
    </dl>
  );
}

/** The model's sort, by category, marking where the student chose differently. */
export function SortModel<K extends string>({ items, options, labelOf, model, value, t }: {
  items: { id: string; text: string; note?: string }[]; options: readonly K[]; labelOf: (k: K) => string;
  model: (item: { id: string }) => K; value: Record<string, K>; t: T;
}) {
  return (
    <dl className="studio-dl">
      {options.map((k) => {
        const here = items.filter((item) => model(item) === k);
        return (
          <div key={k}>
            <dt>{labelOf(k)}</dt>
            <dd>{here.length === 0 ? <span className="muted">{t.steps.review.modelEmpty}</span> : (
              <ul>{here.map((item) => {
                const mine = value[item.id];
                return (
                  <li key={item.id}>
                    {item.text}
                    {mine && mine !== k && <span className="studio-diff"> ({t.steps.review.sortDiff(labelOf(mine))})</span>}
                    {item.note && <span className="muted studio-fact-note"> {item.note}</span>}
                  </li>
                );
              })}</ul>
            )}</dd>
          </div>
        );
      })}
    </dl>
  );
}
