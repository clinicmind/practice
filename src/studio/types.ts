/**
 * The case formulation and treatment planning studio (docs/design/2026-12-15-person-centred.md, "個案概念化與治療規劃工作坊").
 * Case texts live in src/studio/cases/<locale>.ts so the owner can review them in one place.
 * All three clients are fictional.
 */

/** The 5P grid, in the order it is taught. */
export const FIVE_P = ['presenting', 'predisposing', 'precipitating', 'perpetuating', 'protective'] as const;
export type P = (typeof FIVE_P)[number];
export const isP = (v: unknown): v is P => (FIVE_P as readonly unknown[]).includes(v);

/** The parts of a maintenance cycle a goal can act on (the dropdown in the treatment-plan step). */
export const CYCLE_PARTS = ['trigger', 'thought', 'feeling', 'behaviour', 'consequence', 'strength'] as const;
export type CyclePart = (typeof CYCLE_PARTS)[number];
export const isCyclePart = (v: unknown): v is CyclePart => (CYCLE_PARTS as readonly unknown[]).includes(v);

export interface Line { kind: 'client' | 'therapist' | 'cue'; text: string }
export interface Excerpt { label: string; lines: Line[] }

export interface ModelGoal { goal: string; part: CyclePart; intervention: string; rationale: string }

export interface StudioCase {
  id: string;
  title: string;
  /** One line for the index card. */
  summary: string;
  file: {
    intake: string[];
    excerpts: Excerpt[];
    measure: { name: string; score: string; note: string };
  };
  /** Facts the student sorts into the 5P grid; `p` is where the model puts it. */
  facts: { id: string; text: string; p: P; note?: string }[];
  /** Only for a case with risk: the student must note risk and protective factors and one safety-plan step. */
  risk?: {
    intro: string;
    model: { risk: string[]; protective: string[]; safety: string[]; consult: string };
  };
  newInfo: Excerpt;
  model: {
    problems: string[];
    mechanism: string;
    disconfirm: string;
    culture: string;
    cultureEffect: string;
    opening: string;
    goals: ModelGoal[];
    measure: string;
    behaviour: string;
    review: string;
    revisedLine: string;
    revisedGoal: string;
  };
}

export const STEP_KEYS = ['file', 'problems', 'risk', 'fivep', 'mechanism', 'culture', 'sharing', 'plan', 'newinfo', 'review'] as const;
export type StepKey = (typeof STEP_KEYS)[number];

/** The steps of one case: the risk step only where the case has risk. */
export const stepsFor = (c: Pick<StudioCase, 'risk'>): StepKey[] => STEP_KEYS.filter((k) => k !== 'risk' || Boolean(c.risk));
