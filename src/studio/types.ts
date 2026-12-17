/**
 * The case formulation and treatment planning studio (docs/design/2026-12-15-person-centred.md, "個案概念化與治療規劃工作坊").
 * Case texts live in src/studio/content/<locale>.ts so the owner can review them in one place.
 * All the clients are fictional. M, L and W are general cases; R (EFT) and J (DBT) follow the course's EFT and DBT stages.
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

/** Where an approach-specific case says its steps come from, and how strong the evidence is. */
export interface Evidence { text: string; refs: { text: string; verify: boolean }[] }

export interface RiskBlock {
  intro: string;
  model: { risk: string[]; protective: string[]; safety: string[]; consult: string };
}

interface CaseBase {
  id: string;
  title: string;
  /** One line for the index card. */
  summary: string;
  file: {
    intake: string[];
    excerpts: Excerpt[];
    measure: { name: string; score: string; note: string };
  };
  /** Only for a case with risk: the student must note risk and protective factors and one safety-plan step. */
  risk?: RiskBlock;
  newInfo: Excerpt;
  evidence?: Evidence;
}

/** The general cases (M, L, W): a 5P formulation and a maintenance cycle. */
export interface GeneralCase extends CaseBase {
  kind: 'general';
  /** Facts the student sorts into the 5P grid; `p` is where the model puts it. */
  facts: { id: string; text: string; p: P; note?: string }[];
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

/**
 * Emotion-focused therapy (Greenberg & Goldman, 2007): markers in the session, the core pain and emotion scheme,
 * the type of each emotion, and the task each marker calls for. `none` is a moment with no task marker yet,
 * where the work is empathic exploration.
 */
export const EFT_MARKERS = ['feltSense', 'split', 'unfinished', 'puzzling', 'none'] as const;
export type EftMarker = (typeof EFT_MARKERS)[number];
export const isEftMarker = (v: unknown): v is EftMarker => (EFT_MARKERS as readonly unknown[]).includes(v);
export const EFT_TASKS = ['focusing', 'twoChair', 'emptyChair', 'unfolding', 'exploration'] as const;
export type EftTask = (typeof EFT_TASKS)[number];
export const isEftTask = (v: unknown): v is EftTask => (EFT_TASKS as readonly unknown[]).includes(v);
export const TASK_FOR_MARKER: Record<EftMarker, EftTask> = {
  feltSense: 'focusing', split: 'twoChair', unfinished: 'emptyChair', puzzling: 'unfolding', none: 'exploration',
};
export const EMOTION_TYPES = ['primaryAdaptive', 'primaryMaladaptive', 'secondary', 'instrumental'] as const;
export type EmotionType = (typeof EMOTION_TYPES)[number];
export const isEmotionType = (v: unknown): v is EmotionType => (EMOTION_TYPES as readonly unknown[]).includes(v);

export interface EftCase extends CaseBase {
  kind: 'eft';
  /** Session moments the student sorts by marker; `marker` is where the model puts it. */
  moments: { id: string; text: string; marker: EftMarker; note?: string }[];
  /** Feelings the student sorts by type. */
  emotions: { id: string; text: string; type: EmotionType; note?: string }[];
  model: {
    problems: string[];
    core: string;
    scheme: string;
    need: string;
    interrupt: string;
    tasks: { marker: string; task: EftTask; why: string; hold: string }[];
    focus: string;
    opening: string;
    revisedLine: string;
    revisedGoal: string;
  };
}

/** Dialectical behaviour therapy (Linehan, 1993, 2015; Rizvi, 2019): the target hierarchy, in order, and the parts of a chain. */
export const DBT_LEVELS = ['lifeThreatening', 'therapyInterfering', 'qualityOfLife', 'skills'] as const;
export type DbtLevel = (typeof DBT_LEVELS)[number];
export const isDbtLevel = (v: unknown): v is DbtLevel => (DBT_LEVELS as readonly unknown[]).includes(v);
export const CHAIN_PARTS = ['vulnerability', 'prompt', 'link', 'behaviour', 'consequence'] as const;
export type ChainPart = (typeof CHAIN_PARTS)[number];
export const isChainPart = (v: unknown): v is ChainPart => (CHAIN_PARTS as readonly unknown[]).includes(v);
/** The two skills the DBT stage teaches, plus lowering vulnerability and the student's own idea. */
export const DBT_SKILLS = ['stopFirst', 'sayNeeds', 'lowerVulnerability', 'other'] as const;
export type DbtSkill = (typeof DBT_SKILLS)[number];
export const isDbtSkill = (v: unknown): v is DbtSkill => (DBT_SKILLS as readonly unknown[]).includes(v);

export interface DbtCase extends CaseBase {
  kind: 'dbt';
  risk: RiskBlock;
  /** Behaviours the student places in the hierarchy. */
  targets: { id: string; text: string; level: DbtLevel; note?: string }[];
  /** The chain in the model's order. */
  chain: { id: string; text: string; part: ChainPart; note?: string }[];
  /** The order the links are shown in first: a shuffle of `chain`. */
  chainStart: string[];
  model: {
    sensitivity: string;
    environment: string;
    learned: string;
    opening: string;
    first: string;
    missing: string;
    solutions: { link: string; skill: DbtSkill; what: string; why: string }[];
    reason: string;
    step: string;
    say: string;
    revisedLine: string;
    revisedGoal: string;
  };
}

export type StudioCase = GeneralCase | EftCase | DbtCase;
export type CaseKind = StudioCase['kind'];
export const CASE_KINDS: CaseKind[] = ['general', 'eft', 'dbt'];

export const STEP_KEYS = [
  'file', 'problems', 'risk', 'fivep', 'mechanism', 'culture', 'sharing', 'plan',
  'markers', 'emotions', 'pain', 'tasks',
  'biosocial', 'targets', 'chain', 'solutions', 'commitment',
  'newinfo', 'review',
] as const;
export type StepKey = (typeof STEP_KEYS)[number];

const GENERAL_STEPS: StepKey[] = ['file', 'problems', 'risk', 'fivep', 'mechanism', 'culture', 'sharing', 'plan', 'newinfo', 'review'];
const EFT_STEPS: StepKey[] = ['file', 'problems', 'markers', 'emotions', 'pain', 'tasks', 'sharing', 'newinfo', 'review'];
/** Risk comes straight after the file: the hierarchy starts with life-threatening behaviour, so it is checked first. */
const DBT_STEPS: StepKey[] = ['file', 'risk', 'biosocial', 'targets', 'chain', 'solutions', 'commitment', 'newinfo', 'review'];

/** The steps of one case. General: the risk step only where the case has risk. DBT: always. */
export const stepsFor = (c: { kind: CaseKind; risk?: unknown }): StepKey[] => {
  if (c.kind === 'eft') return [...EFT_STEPS];
  if (c.kind === 'dbt') return [...DBT_STEPS];
  return GENERAL_STEPS.filter((k) => k !== 'risk' || Boolean(c.risk));
};
