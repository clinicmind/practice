import { isDecision } from '../content/schema';
import type { CohortDecision, Course } from '../supervisor/api';
import type { CohortAttempt } from '../supervisor/triage';
import { feedbackState, type DecisionFeedbackRow, type FeedbackRow, type FeedbackState } from './model';

/** Excel opens a UTF-8 file as Chinese text only when it starts with this mark. */
export const BOM = '﻿';

/** One cell. A text that a spreadsheet would run as a formula (starts with = + - @ tab or return) gets a leading ' so it stays text. */
export function csvCell(v: string | number | null): string {
  if (v === null) return '';
  if (typeof v === 'number') return String(v);
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export type ExportLabels = {
  /** The 14 column names, in order. */
  headers: string[];
  /** The "Type" column: practice response or walkthrough answer. */
  typeName: (kind: 'attempt' | 'decision') => string;
  level: (level: string) => string;
  state: (s: FeedbackState) => string;
  criterionN: (n: number) => string;
};

/**
 * The cohort's practice responses and walkthrough answers with the supervisor's scores, as CSV text with a byte order mark.
 * One row per practice response and one row per walkthrough decision point answer, told apart by the Type column. Built in the
 * browser from data the supervisor already has on screen; nothing here sends anything anywhere.
 */
export function buildExportCsv(a: {
  students: { id: string; displayName: string }[];
  attempts: CohortAttempt[];
  feedback: FeedbackRow[];
  decisions: CohortDecision[];
  decisionFeedback: DecisionFeedbackRow[];
  course: Course;
  labels: ExportLabels;
}): string {
  const names = new Map(a.students.map((s) => [s.id, s.displayName]));
  const byAttempt = new Map(a.feedback.map((f) => [f.attemptId, f]));
  const byDecision = new Map(a.decisionFeedback.map((f) => [f.decisionRowId, f]));
  const drills = new Map<string, { slug: string; level: string; criteria: string[] }>();
  // A walkthrough session is found by its id; its decision points by their codes (to read the option the student chose).
  const sessions = new Map<string, { slug: string; options: Map<string, Map<string, string>> }>();
  for (const [slug, b] of Object.entries(a.course.bundles)) {
    for (const d of b.drills) drills.set(d.id, { slug, level: d.level, criteria: d.criteria });
    for (const se of b.sessions) {
      const options = new Map<string, Map<string, string>>();
      for (const t of se.turns) if (isDecision(t) && t.options) options.set(t.id, new Map(t.options.map((o) => [o.id, o.text])));
      sessions.set(se.id, { slug, options });
    }
  }
  const stageTitle = new Map(a.course.stages.map((s) => [s.stage, s.title]));
  const moduleTitle = new Map(a.course.stages.flatMap((s) => s.index.modules.map((m) => [m.slug, m.title] as const)));
  const where = (slug: string | undefined) => [slug ? stageTitle.get(a.course.stageOf[slug] ?? '') ?? '' : '', slug ? moduleTitle.get(slug) ?? slug : ''];

  type Out = { userId: string; kind: 0 | 1; createdAt: string; id: string; cells: (string | number | null)[] };
  const out: Out[] = [];
  for (const x of a.attempts) {
    if (!names.has(x.userId)) continue;
    const d = drills.get(x.itemId);
    const f = byAttempt.get(x.id);
    const ticked = x.criteriaMet.flatMap((met, i) => (met ? [d?.criteria[i] ?? a.labels.criterionN(i + 1)] : []));
    out.push({ userId: x.userId, kind: 0, createdAt: x.createdAt, id: x.id, cells: [
      names.get(x.userId)!, a.labels.typeName('attempt'), ...(d ? where(d.slug) : ['', '']), d ? a.labels.level(d.level) : '',
      x.itemId, '', '', x.response, ticked.join(' / '), x.createdAt, f?.score ?? null, f?.comment ?? '', a.labels.state(feedbackState(f)),
    ] });
  }
  for (const x of a.decisions) {
    if (!names.has(x.userId)) continue;
    const se = sessions.get(x.sessionId);
    const f = byDecision.get(x.id);
    const chosen = x.optionId ? se?.options.get(x.decisionId)?.get(x.optionId) ?? x.optionId : '';
    out.push({ userId: x.userId, kind: 1, createdAt: x.createdAt, id: x.id, cells: [
      names.get(x.userId)!, a.labels.typeName('decision'), ...where(se?.slug), '',
      x.decisionId, x.sessionId, chosen, x.response ?? '', '', x.createdAt, f?.score ?? null, f?.comment ?? '', a.labels.state(feedbackState(f)),
    ] });
  }
  out.sort((x, y) => names.get(x.userId)!.localeCompare(names.get(y.userId)!) || x.userId.localeCompare(y.userId) || x.kind - y.kind || x.createdAt.localeCompare(y.createdAt) || x.id.localeCompare(y.id));

  const lines = [a.labels.headers.map(csvCell).join(','), ...out.map((o) => o.cells.map(csvCell).join(','))];
  return BOM + lines.join('\r\n') + '\r\n';
}

/** Saves text as a file in the browser. Only the browser is involved. */
export function downloadTextFile(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
