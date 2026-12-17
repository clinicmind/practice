import type { Score } from './model';

/**
 * The four score words live in the i18n files under `feedback.score`. Approved by the owner on 2026-12-17 ("I approve every decision, follow your recommendations").
 * Flip this to true only after the owner approves the wording in both languages; until then the supervisor screen says
 * so. Same practice as RUBRIC_REVIEWED in src/reports/rubric.ts.
 */
export const SCORE_LABELS_REVIEWED = true;

export const SCORES: readonly Score[] = [1, 2, 3, 4];
