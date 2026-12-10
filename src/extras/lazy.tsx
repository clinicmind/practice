import { lazy } from 'react';

/**
 * The extras screens are loaded in every build except one made with VITE_PRACTICE_EXTRAS=false, and in tests.
 * In a build with the extras switched off this is a build-time `false`, so the bundler drops the dynamic imports
 * below and none of the extras code is part of the shipped files.
 */
export const EXTRAS_IN_BUILD: boolean =
  import.meta.env.VITE_PRACTICE_EXTRAS !== 'false' || import.meta.env.MODE === 'test';

export const LazyReviseOnce = EXTRAS_IN_BUILD
  ? lazy(() => import('./ReviseOnce').then((m) => ({ default: m.ReviseOnce })))
  : null;
export const LazyPrepPage = EXTRAS_IN_BUILD
  ? lazy(() => import('./PrepPage').then((m) => ({ default: m.PrepPage })))
  : null;
export const LazyReviewPage = EXTRAS_IN_BUILD
  ? lazy(() => import('./ReviewPage').then((m) => ({ default: m.ReviewPage })))
  : null;
export const LazyHomeCards = EXTRAS_IN_BUILD
  ? lazy(() => import('./HomeCards').then((m) => ({ default: m.HomeCards })))
  : null;
export const LazyCriteriaPeek = EXTRAS_IN_BUILD
  ? lazy(() => import('./Scaffold').then((m) => ({ default: m.CriteriaPeek })))
  : null;
export const LazyOtherModel = EXTRAS_IN_BUILD
  ? lazy(() => import('./Scaffold').then((m) => ({ default: m.OtherLanguageModel })))
  : null;
export const LazyCompareCheck = EXTRAS_IN_BUILD
  ? lazy(() => import('./CompareCheck').then((m) => ({ default: m.CompareCheck })))
  : null;
export const LazyProgressPage = EXTRAS_IN_BUILD
  ? lazy(() => import('../evidence/ProgressPage').then((m) => ({ default: m.ProgressPage })))
  : null;
export const LazyEvidencePanel = EXTRAS_IN_BUILD
  ? lazy(() => import('../routes/supervisor/EvidencePanel').then((m) => ({ default: m.EvidencePanel })))
  : null;
