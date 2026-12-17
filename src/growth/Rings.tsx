import { LEVELS } from '../content/schema';
import { useT } from '../i18n';
import { PASS_THRESHOLD } from '../progress/rules';
import type { Attempt } from '../progress/types';
import { latestByItem, metNow, type DrillFact } from './facts';

/**
 * A progress ring toward holding a level: eight arcs, one for each item met (PASS_THRESHOLD). Decorative: the same
 * information is always given in text beside it or in a visually hidden line.
 */
export function LevelRing({ met, size = 40 }: { met: number; size?: number }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  const gap = 2.2;
  const seg = c / PASS_THRESHOLD - gap;
  const on = Math.min(met, PASS_THRESHOLD);
  return (
    <svg className={on >= PASS_THRESHOLD ? 'growth-ring held' : 'growth-ring'} width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      {Array.from({ length: PASS_THRESHOLD }, (_, i) => (
        <circle key={i} cx="20" cy="20" r={r} fill="none" className={i < on ? 'arc on' : 'arc'}
          strokeDasharray={`${seg} ${c - seg}`} strokeDashoffset={-(i * (c / PASS_THRESHOLD)) + c / 4} />
      ))}
      {on >= PASS_THRESHOLD && <path className="tick" d="M14 20.5l4 4 8-9" fill="none" />}
    </svg>
  );
}

/** Three small rings (easy, medium, hard) for a module on the stage page, with the same in words for screen readers. */
export function ModuleRings({ drills, attempts }: { drills: readonly DrillFact[]; attempts: readonly Attempt[] }) {
  const s = useT();
  const latest = latestByItem(attempts);
  const rows = LEVELS.map((lv) => ({ lv, met: drills.filter((d) => d.level === lv && metNow(latest, d.id)).length }));
  return (
    <span className="growth-rings">
      {rows.map(({ lv, met }) => <LevelRing key={lv} met={met} size={28} />)}
      <span className="visually-hidden">
        {s.growth.rings.label}: {rows.map(({ lv, met }) => (met >= PASS_THRESHOLD ? s.growth.rings.held(s.levels[lv]) : s.growth.rings.ring(s.levels[lv], met))).join('; ')}
      </span>
    </span>
  );
}
