import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { en } from '../src/i18n/en';
import { zhHans } from '../src/i18n/zh-Hans';

// Both builds use the REAL course content (see e2e/build-variants.sh).
const REAL = 'http://127.0.0.1:4175'; // normal build: REVIEW.md has no zh-Hans row
const HANS = 'http://127.0.0.1:4181'; // test-only zh-Hans row for module 1 (intake)

const lang = (page: Page) => page.evaluate(() => document.documentElement.lang);

test.describe('normal build: no Simplified Chinese on the live site', () => {
  test.use({ baseURL: REAL });

  test('no zh-Hans files are shipped, and en / zh-Hant still are', () => {
    expect(existsSync('dist-real/content/zh-Hans')).toBe(false);
    expect(existsSync('dist-real/content/en/stages.json')).toBe(true);
    expect(existsSync('dist-real/content/zh-Hant/stages.json')).toBe(true);
  });

  test('the switch offers only Traditional Chinese, in English and in Traditional Chinese', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: '繁體中文' })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('button', { name: '简体中文' })).toHaveCount(0);
    await page.getByRole('button', { name: '繁體中文' }).click();
    await expect(page.getByRole('button', { name: 'English' })).toBeVisible();
    await expect(page.getByRole('button', { name: '简体中文' })).toHaveCount(0);
  });

  test('a saved zh-Hans choice falls back to Traditional Chinese', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cm.practice.locale', 'zh-Hans'));
    await page.goto('/');
    await expect.poll(() => lang(page)).toBe('zh-Hant');
  });
});

test.describe('test build with a zh-Hans review row', () => {
  test.use({ baseURL: HANS });

  test('the shipped zh-Hans files hold only module 1; Simplified, not Traditional', () => {
    const idx = JSON.parse(readFileSync('dist-hans/content/zh-Hans/foundations/index.json', 'utf8'));
    expect(idx.modules.filter((m: { reviewed: boolean }) => m.reviewed).map((m: { slug: string }) => m.slug)).toEqual(['intake']);
    expect(existsSync('dist-hans/content/zh-Hans/foundations/intake/module.json')).toBe(true);
    expect(existsSync("dist-hans/content/zh-Hans/foundations/alliance/module.json")).toBe(false);
    const text = readFileSync('dist-hans/content/zh-Hans/foundations/intake/module.json', 'utf8');
    expect(text).toContain('个案');
    expect(text).not.toContain('個案');
  });

  test('English offers both; the choice switches the interface and module 1, is saved and survives a reload', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: '繁體中文' })).toBeVisible();
    await page.getByRole('button', { name: '简体中文' }).click();
    await expect(page.getByText(zhHans.footer)).toBeVisible();
    expect(await lang(page)).toBe('zh-Hans');
    // module 1 is Simplified; the other modules show their English title (not registered for zh-Hans)
    await page.getByRole('link', { name: '基础' }).click();
    await page.getByRole('link', { name: /初次会谈/ }).first().click();
    await expect(page).toHaveURL(/\/m\/intake$/);
    await expect(page.locator('main')).not.toContainText('個案');
    await expect(page.locator('main')).toContainText('个案');
    await page.reload();
    await expect(page.getByText(zhHans.footer)).toBeVisible();
    expect(await lang(page)).toBe('zh-Hans');
    expect(await page.evaluate(() => localStorage.getItem('cm.practice.locale'))).toBe('zh-Hans');
    await page.getByRole('button', { name: 'English' }).click();
    await expect(page.getByText(en.footer)).toBeVisible();
    expect(await lang(page)).toBe('en');
  });
});
