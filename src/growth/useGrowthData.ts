import { useMemo } from 'react';
import { useCourse, type CourseData } from '../extras/useCourse';
import type { StepModule } from './nextStep';
import { loadCheckIns, loadSettings, type GrowthSettings } from './storage';
import type { CheckIn } from './schedule';
import { useGrowth } from './GrowthContext';

export interface GrowthData extends CourseData {
  /** Modules the student can open now, in course order, with their whole item list and walkthrough. */
  modules: StepModule[];
  checkIns: CheckIn[];
  settings: GrowthSettings;
  /** Every practice timestamp: answers, decisions, reflections and check-ins. */
  activity: string[];
}
export type GrowthState = { status: 'loading' } | { status: 'error'; reload: () => void } | { status: 'ready'; data: GrowthData; reload: () => void };

/** The course as the student can open it (useCourse) plus the growth settings kept in this browser. */
export function useGrowthData(version = 0): GrowthState {
  const { storage } = useGrowth();
  const course = useCourse();
  return useMemo<GrowthState>(() => {
    if (course.status !== 'ready') return course;
    const d = course.data;
    const modules: StepModule[] = [];
    for (const it of d.items) {
      if (modules.some((m) => m.stage === it.stage && m.slug === it.slug)) continue;
      modules.push({ stage: it.stage, slug: it.slug, title: it.moduleTitle, drills: it.bundle.drills, sessions: it.bundle.sessions });
    }
    const checkIns = loadCheckIns(storage);
    const activity = [...d.attempts, ...d.decisions, ...d.reflections].map((x) => x.createdAt).concat(checkIns.map((c) => c.at));
    return { status: 'ready', reload: course.reload, data: { ...d, modules, checkIns, settings: loadSettings(storage), activity } };
    // `version` re-reads the browser settings after the student changes them.
  }, [course, storage, version]);
}
