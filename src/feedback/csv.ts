import type { Course } from '../supervisor/api';
import type { CohortAttempt } from '../supervisor/triage';
import { feedbackState, type FeedbackRow, type FeedbackState } from './model';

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
  /** The 11 column names, in order. */
  headers: string[];
  level: (level: string) => string;
  state: (s: FeedbackState) => string;
  criterionN: (n: number) => string;
};

/**
 * The cohort's responses with the supervisor's scores, as CSV text with a byte order mark. Built in the browser from data
 * the supervisor already has on screen; nothing here sends anything anywhere.
 */
export function buildExportCsv(a: {
  students: { id: string; displayName: string }[];
  attempts: CohortAttempt[];
  feedback: FeedbackRow[];
  course: Course;
  labels: ExportLabels;
}): string {
  const names = new Map(a.students.map((s) => [s.id, s.displayName]));
  const byAttempt = new Map(a.feedback.map((f) => [f.attemptId, f]));
  const drills = new Map<string, { slug: string; level: string; criteria: string[] }>();
  for (const [slug, b] of Object.entries(a.course.bundles)) for (const d of b.drills) drills.set(d.id, { slug, level: d.level, criteria: d.criteria });
  const stageTitle = new Map(a.course.stages.map((s) => [s.stage, s.title]));
  const moduleTitle = new Map(a.course.stages.flatMap((s) => s.index.modules.map((m) => [m.slug, m.title] as const)));

  const mine = a.attempts
    .filter((x) => names.has(x.userId))
    .sort((x, y) => names.get(x.userId)!.localeCompare(names.get(y.userId)!) || x.userId.localeCompare(y.userId) || x.createdAt.localeCompare(y.createdAt) || x.id.localeCompare(y.id));

  const lines = [a.labels.headers.map(csvCell).join(',')];
  for (const x of mine) {
    const d = drills.get(x.itemId);
    const f = byAttempt.get(x.id);
    const ticked = x.criteriaMet.flatMap((met, i) => (met ? [d?.criteria[i] ?? a.labels.criterionN(i + 1)] : []));
    lines.push([
      names.get(x.userId)!,
      d ? stageTitle.get(a.course.stageOf[d.slug] ?? '') ?? '' : '',
      d ? moduleTitle.get(d.slug) ?? d.slug : '',
      d ? a.labels.level(d.level) : '',
      x.itemId,
      x.response,
      ticked.join(' / '),
      x.createdAt,
      f?.score ?? null,
      f?.comment ?? '',
      a.labels.state(feedbackState(f)),
    ].map(csvCell).join(','));
  }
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
