import { ILLUSTRATIONS, type IllustrationName } from './manifest';

/**
 * One of the owner-approved illustrations (public/img/, made by scripts/make-illustrations.py).
 *
 * Pictures belong where students orient, wait or have just finished: the entry page, stage and module pages,
 * sign-in, empty states, the end of a level. Never on a walkthrough, inside a practice question, or on a supervisor
 * page that shows a student's answers (e2e/illustrations.spec.ts checks this).
 *
 * `alt` defaults to "": most pictures sit next to text that already says the same thing, so a screen reader should
 * skip them. Pass a real alt (from the i18n strings) only where the picture stands alone.
 * Every picture is lazy unless `eager` (only the entry page's first picture, which is above the fold).
 */
export function Illustration({ name, sizes, alt = '', eager = false, className }: {
  name: IllustrationName;
  /** The `sizes` attribute: how wide the picture is drawn, so the browser picks the smallest file that is sharp. */
  sizes: string;
  alt?: string;
  eager?: boolean;
  className?: string;
}) {
  const info = ILLUSTRATIONS[name];
  const widths: readonly number[] = info.widths;
  const largest = widths[widths.length - 1]!;
  return (
    <img
      className={className ? `illustration ${className}` : 'illustration'}
      src={illustrationSrc(name, widths[Math.min(1, widths.length - 1)]!)}
      srcSet={widths.map((w) => `${illustrationSrc(name, w)} ${w}w`).join(', ')}
      sizes={sizes}
      width={largest}
      height={Math.round((largest * info.height) / info.width)}
      alt={alt}
      decoding="async"
      loading={eager ? 'eager' : 'lazy'}
      {...(eager ? { fetchpriority: 'high' } : {})}
    />
  );
}

export function illustrationSrc(name: IllustrationName, width: number): string {
  return `/img/${name}-${width}.webp`;
}

/** The three practice levels, in order, as their stone icons. */
export const LEVEL_ICONS = { easy: 'level-1', medium: 'level-2', hard: 'level-3' } as const;

/** Module pictures, by module slug. A module without one simply shows none. */
export const MODULE_ART: Record<string, IllustrationName> = Object.fromEntries(
  (Object.keys(ILLUSTRATIONS) as IllustrationName[]).filter((n) => n.startsWith('module-')).map((n) => [n.slice('module-'.length), n]),
);

/** Stage covers, by stage id. A stage without one simply shows none. */
export const STAGE_COVERS: Record<string, IllustrationName> = {
  foundations: 'stage-foundations',
  eft: 'stage-eft',
  dbt: 'stage-dbt',
};

/** The same covers cropped close around the drawing, for the small pictures in the entry page's stage list. */
export const STAGE_THUMBS: Record<string, IllustrationName> = {
  foundations: 'stage-foundations-thumb',
  eft: 'stage-eft-thumb',
  dbt: 'stage-dbt-thumb',
};
