import { describe, expect, test } from 'vitest';
import { isCacheableImage, isCacheableJson, isContentRequest, isIllustration, isLazyAsset } from './rules';

const O = 'https://practice.example';
const u = (p: string, origin = O) => new URL(p, origin);
const res = (status: number, type: string) => ({ ok: status >= 200 && status < 300, status, headers: new Headers({ 'content-type': type }) });

describe('service worker cache rules', () => {
  test('course content: our own /content/*.json only', () => {
    expect(isContentRequest(u('/content/en/stages.json'), O)).toBe(true);
    expect(isContentRequest(u('/content/zh-Hant/foundations/intake/module.json'), O)).toBe(true);
    expect(isContentRequest(u('/content/en/foundations/intake/models.json'), O)).toBe(true);
    expect(isContentRequest(u('/content/en/stages.json', 'https://other.example'), O)).toBe(false);
    expect(isContentRequest(u('/content/en/readme.html'), O)).toBe(false);
    expect(isContentRequest(u('/s/foundations'), O)).toBe(false);
  });

  test('the backend is never cached: another origin, whatever the path', () => {
    expect(isContentRequest(u('/rest/v1/attempts', 'https://x.supabase.co'), O)).toBe(false);
    expect(isLazyAsset(u('/assets/a.woff2', 'https://x.supabase.co'), O)).toBe(false);
  });

  test('fonts and Chinese font stylesheets are cached on first use', () => {
    expect(isLazyAsset(u('/assets/noto-sans-tc-100-normal-abc123.woff2'), O)).toBe(true);
    expect(isLazyAsset(u('/assets/cjk-Xy12.css'), O)).toBe(true);
    expect(isLazyAsset(u('/assets/index-abc.js'), O)).toBe(false);
  });

  test('illustrations: our own /img/*.webp only, and only a real image answer is kept', () => {
    expect(isIllustration(u('/img/landing-hero-800.webp'), O)).toBe(true);
    expect(isIllustration(u('/img/level-1-96.webp'), O)).toBe(true);
    expect(isIllustration(u('/img/landing-hero-800.webp', 'https://other.example'), O)).toBe(false);
    expect(isIllustration(u('/og-image.png'), O)).toBe(false);
    expect(isIllustration(u('/img/x.svg'), O)).toBe(false);
    expect(isCacheableImage(res(200, 'image/webp'))).toBe(true);
    expect(isCacheableImage(res(200, 'text/html; charset=utf-8'))).toBe(false);
    expect(isCacheableImage(res(404, 'image/webp'))).toBe(false);
  });

  test('only a real JSON answer is kept: the SPA fallback page (200 text/html) is not', () => {
    expect(isCacheableJson(res(200, 'application/json'))).toBe(true);
    expect(isCacheableJson(res(200, 'application/json; charset=utf-8'))).toBe(true);
    expect(isCacheableJson(res(200, 'text/html; charset=utf-8'))).toBe(false);
    expect(isCacheableJson(res(404, 'application/json'))).toBe(false);
    expect(isCacheableJson(res(500, 'application/json'))).toBe(false);
  });
});
