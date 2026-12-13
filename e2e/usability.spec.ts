import { expect, test, type Page } from '@playwright/test';

// Fixes from the first real-browser trial. The normal build (port 4173, fixture content) unless a describe says otherwise.
// All text is fictional.
const LONG = 'A response that is long enough to count.';
const GUEST = 'http://127.0.0.1:4180';

async function answerDrill(page: Page, ticks = 2) {
  await page.getByRole('textbox', { name: /your response/i }).fill(LONG);
  await page.getByRole('button', { name: /submit response/i }).click();
  for (let i = 0; i < ticks; i++) await page.getByRole('checkbox').nth(i).check();
  await page.getByRole('button', { name: /save self-check/i }).click();
  await expect(page.getByText('Example response')).toBeVisible();
}
const noOverflow = async (page: Page) => {
  const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(sw).toBeLessThanOrEqual(cw);
};
const lum = ([r, g, b]: number[]) => {
  const f = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const rgb = (s: string) => (s.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);

for (const width of [1280, 360]) {
  test.describe(`${width}px wide`, () => {
    test.use({ viewport: { width, height: 800 } });

    test('the language switch lists every language and marks the current one', async ({ page }) => {
      await page.goto('/');
      const en = page.getByRole('button', { name: 'English' });
      const zh = page.getByRole('button', { name: '繁體中文' });
      await expect(en).toBeVisible();
      await expect(zh).toBeVisible();
      await expect(en).toHaveAttribute('aria-current', 'true');
      await expect(zh).not.toHaveAttribute('aria-current', 'true');
      await noOverflow(page);
      await en.click({ force: true }); // the current language is not a control: nothing happens
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await zh.click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant');
      await expect(page.getByRole('button', { name: '繁體中文' })).toHaveAttribute('aria-current', 'true');
      await expect(page.getByRole('button', { name: 'English' })).not.toHaveAttribute('aria-current', 'true');
      await noOverflow(page);
    });

    test('practice: after a reload it opens on the next unanswered question; going back shows Next question', async ({ page }) => {
      await page.goto('/m/intake/drills/easy');
      for (let i = 0; i < 2; i++) {
        await answerDrill(page);
        await page.getByRole('button', { name: /next question/i }).click();
      }
      await page.goto('/m/intake/drills/easy');
      await expect(page.getByText('Question 3 of 10')).toBeVisible();
      await page.getByRole('button', { name: 'Previous question' }).click();
      await expect(page.getByText('Question 2 of 10')).toBeVisible();
      await page.getByRole('button', { name: 'Next question' }).click();
      await expect(page.getByText('Question 3 of 10')).toBeVisible();
      await noOverflow(page);
    });

    test('practice: Next question goes back to the top of the page', async ({ page }) => {
      await page.goto('/m/intake/drills/easy');
      await answerDrill(page);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
      await page.getByRole('button', { name: /next question/i }).click();
      await expect(page.getByText('Question 2 of 10')).toBeVisible();
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
      await expect(page.getByText('Question 2 of 10')).toBeFocused();
    });

    test('practice: "What to aim for" is on the page, in English and in Chinese', async ({ page }) => {
      await page.goto('/m/intake/drills/easy');
      await expect(page.getByRole('heading', { name: 'What to aim for' })).toBeVisible();
      await page.getByRole('button', { name: '繁體中文' }).click();
      await expect(page.getByRole('heading', { name: '評分標準' })).toBeVisible();
    });

    test('a disabled button is still readable: 4.5:1 or more', async ({ page }) => {
      await page.goto('/m/intake/drills/easy');
      const submit = page.getByRole('button', { name: /submit response/i });
      await expect(submit).toBeDisabled();
      const [fg, bg, opacity] = await submit.evaluate((el) => { const c = getComputedStyle(el); return [c.color, c.backgroundColor, c.opacity]; });
      expect(Number(opacity)).toBe(1);
      expect(ratio(rgb(fg), rgb(bg))).toBeGreaterThanOrEqual(4.5);
    });

    test('revise once more: a "none of these" option, and the practice note beside the box', async ({ page }) => {
      await page.goto('/m/intake/drills/easy');
      await answerDrill(page);
      await expect(page.getByText('This is practice. It is not saved and does not affect passing.')).toBeVisible();
      await page.getByRole('radio', { name: 'None of these / something else' }).check();
      await page.getByRole('textbox', { name: 'Your second version' }).fill('Another try');
      await page.getByRole('button', { name: 'Put the two versions side by side' }).click();
      await expect(page.getByText('You wanted to improve something other than these criteria.')).toBeVisible();
      await noOverflow(page);
    });

    test('progress with nothing yet says what to do first', async ({ page }) => {
      await page.goto('/progress');
      await expect(page.getByText(/that is normal at the start/)).toBeVisible();
      await expect(page.getByText(/Not enough data yet/)).toHaveCount(0);
      await noOverflow(page);
    });
  });
}

test('walkthrough: the options are shuffled, and a finished session can be walked through again', async ({ page }) => {
  const firsts = new Set<string>();
  for (let i = 0; i < 12; i++) {
    await page.goto('/m/intake/walkthrough/intake-s1');
    await expect(page.getByRole('radio').first()).toBeVisible();
    firsts.add((await page.getByRole('radio').first().locator('xpath=ancestor::label').innerText()).trim());
  }
  expect(firsts.size).toBeGreaterThan(1);

  // Finish the session, then walk through it again. Nothing is deleted.
  await page.goto('/m/intake/walkthrough/intake-s1');
  for (let guard = 0; guard < 12 && (await page.getByRole('button', { name: 'Walk through it again' }).count()) === 0; guard++) {
    if (await page.getByRole('radio').count()) {
      await page.getByRole('radio').first().check();
      await page.getByRole('button', { name: /confirm choice/i }).click();
    } else if (await page.getByRole('textbox').count()) {
      await page.getByRole('textbox').fill('my own words');
      await page.getByRole('button', { name: /submit response/i }).click();
    }
    await page.waitForTimeout(50);
  }
  const saved = () => page.evaluate(() => (JSON.parse(localStorage.getItem('cm.practice.v1') ?? '{}').decisions ?? []).length);
  const before = await saved();
  expect(before).toBeGreaterThan(0);
  await expect(page.getByText(/Everything you answered before stays in your record/)).toBeVisible();
  await page.getByRole('button', { name: 'Walk through it again' }).click();
  await expect(page.getByRole('button', { name: /confirm choice/i })).toBeVisible();
  expect(await saved()).toBe(before);
});

test('reflection: an unsaved reflection shows on the supervision prep sheet as waiting, not as "not written"', async ({ page }) => {
  await page.goto('/m/intake/reflect');
  await expect(page.getByText(/This is the reflection for this module/)).toBeVisible();
  await page.getByRole('textbox').first().fill('Half written thought');
  await page.goto('/supervision-prep');
  await expect(page.getByRole('heading', { level: 1, name: 'Supervision prep sheet' })).toBeVisible();
  await expect(page.getByText(/You have a reflection that is not saved yet/)).toBeVisible();
  await expect(page.getByText('You have not written a reflection yet.')).toHaveCount(0);
  await page.goto('/m/intake/reflect');
  await expect(page.getByRole('textbox').first()).toHaveValue('Half written thought');
  await page.getByRole('button', { name: 'Save reflection' }).first().click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await page.goto('/supervision-prep');
  await expect(page.getByRole('heading', { level: 1, name: 'Supervision prep sheet' })).toBeVisible();
  await expect(page.getByText(/You have a reflection that is not saved yet/)).toHaveCount(0);
});

test.describe('self-study (cloud build, nobody signed in)', () => {
  test.use({ baseURL: GUEST });
  test('any module and any level opens directly', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Practise without an account' }).click();
    await expect(page.getByRole('note')).toContainText('Self-study mode');
    await page.goto('/s/foundations/m/alliance');
    await expect(page.getByRole('heading', { level: 1, name: 'Alliance (fixture)' })).toBeVisible();
    await expect(page.getByText('Locked')).toHaveCount(0);
    await page.goto('/s/foundations/m/intake/drills/hard');
    await expect(page.getByRole('heading', { level: 1, name: 'Hard practice' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: /your response/i })).toBeVisible();
  });
});
