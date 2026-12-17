import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Illustration, illustrationSrc } from './Illustration';
import { ILLUSTRATIONS, type IllustrationName } from './manifest';

const IMG = join(__dirname, '../../public/img');
const names = Object.keys(ILLUSTRATIONS) as IllustrationName[];

describe('illustration files', () => {
  test('every size in the manifest is a real WebP in public/img, and nothing else is there', () => {
    const expected = names.flatMap((n) => ILLUSTRATIONS[n].widths.map((w) => illustrationSrc(n, w).replace('/img/', '')));
    expect(readdirSync(IMG).sort()).toEqual([...expected].sort());
    for (const f of expected) {
      const head = readFileSync(join(IMG, f)).subarray(0, 12).toString('latin1');
      expect(head.slice(0, 4) + head.slice(8, 12), f).toBe('RIFFWEBP');
    }
  });

  test('sizes stay small: the hero at most 200 KB, every other file at most 60 KB', () => {
    for (const f of readdirSync(IMG)) {
      const kb = statSync(join(IMG, f)).size / 1024;
      expect(kb, f).toBeLessThanOrEqual(f.startsWith('landing-hero') ? 200 : 60);
    }
  });
});

describe('<Illustration>', () => {
  test('lazy, async, decorative by default, with a srcset and a size that keeps its box', () => {
    const { container } = render(<Illustration name="stage-eft" sizes="22rem" />);
    const img = container.querySelector('img')!;
    expect(img.getAttribute('alt')).toBe('');
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('decoding')).toBe('async');
    expect(img.getAttribute('srcset')).toBe('/img/stage-eft-600.webp 600w, /img/stage-eft-1200.webp 1200w');
    expect(img.getAttribute('sizes')).toBe('22rem');
    expect(img.getAttribute('width')).toBe('1200');
    expect(img.getAttribute('height')).toBe('800');
  });

  test('the one picture above the fold loads at once, with its own alt', () => {
    const { container } = render(<Illustration name="landing-hero" sizes="20rem" alt="A quiet room" eager />);
    const img = container.querySelector('img')!;
    expect(img.getAttribute('alt')).toBe('A quiet room');
    expect(img.getAttribute('loading')).toBe('eager');
    expect(img.getAttribute('fetchpriority')).toBe('high');
  });
});

describe('module pictures', () => {
  test('every module in the course content has a small picture, and each is a real manifest entry', async () => {
    const { MODULE_ART } = await import('./Illustration');
    const slugs = readdirSync(join(__dirname, '../../content/en/stages'), { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .flatMap((d) => readdirSync(join(__dirname, '../../content/en/stages', d.name), { withFileTypes: true }).filter((m) => m.isDirectory()).map((m) => m.name));
    expect(slugs.length).toBe(28);
    // Modules still waiting for an owner-approved picture. A module leaves this list
    // when its picture is approved, and before it is registered in content/REVIEW.md.
    const PENDING_ART: string[] = ['ethics-risk', 'ethics-judgement', 'virtues', 'ethics-culture', 'ethics-records', 'ethics-boundaries', 'ethics-care'];
    for (const slug of slugs) {
      if (PENDING_ART.includes(slug)) {
        expect(MODULE_ART[slug], slug).toBeUndefined();
        continue;
      }
      const name = MODULE_ART[slug];
      expect(name, slug).toBe(`module-${slug}`);
      expect(ILLUSTRATIONS[name as IllustrationName], slug).toBeDefined();
    }
  });
});
