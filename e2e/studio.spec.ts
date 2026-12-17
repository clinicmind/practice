import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { en } from '../src/i18n/en';
import { zhHant } from '../src/i18n/zh-Hant';
import { casesEn, uiEn } from '../src/studio/content/en';
import { casesZhHant, uiZhHant } from '../src/studio/content/zh-Hant';
import type { DbtCase, GeneralCase } from '../src/studio/types';

// The case formulation and treatment planning studio (docs/design/2026-12-15-person-centred.md), switched on in
// dist-person (e2e/build-variants.sh, port 4183). Walks case M from the case file to the self-check in English and
// Traditional Chinese, on a desktop and a 360px phone, with axe (WCAG 2.2 AA and best practice), 44px targets on the
// phone, and no sideways scrolling on every step. Also walks case J (DBT) at 360px in each language, with the same checks. Screenshots go next to the person-centred ones, so the same
// GitHub Actions artifact and ref carry them.
const BASE = 'http://127.0.0.1:4183';
const REAL = 'http://127.0.0.1:4175'; // the normal build: the studio is on (owner opened it to students, 2026-12-17)
const OFF = 'http://127.0.0.1:4179'; // VITE_PRACTICE_STUDIO=false: no studio
const SHOTS = 'test-results/person-centred';
test.use({ baseURL: BASE, reducedMotion: 'reduce' });
mkdirSync(SHOTS, { recursive: true });

const VIEWPORTS = { desktop: { width: 1280, height: 800 }, phone: { width: 360, height: 740 } } as const;
const LOCALES = {
  en: { s: en, ui: uiEn, cases: casesEn },
  'zh-Hant': { s: zhHant, ui: uiZhHant, cases: casesZhHant },
} as const;

let found: string[] = [];
async function accessible(page: Page, name: string) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  for (const v of r.violations) found.push(`${name}: ${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  if ((page.viewportSize()?.width ?? 1280) > 400) return;
  const small = await page.evaluate(() => {
    const bad: string[] = [];
    document.querySelectorAll<HTMLElement>('button, a[href], summary, label.studio-chip').forEach((e) => {
      const b = e.getBoundingClientRect();
      if (!b.width || !b.height) return;
      const inSentence = e.tagName === 'A' && getComputedStyle(e).display === 'inline' && !!e.closest('p, li, blockquote, td, span, label');
      if (!inSentence && b.height < 43.5) bad.push(`${e.tagName}.${e.className} "${(e.textContent ?? '').trim().slice(0, 24)}" ${Math.round(b.height)}px`);
    });
    return bad;
  });
  for (const t of small) found.push(`${name}: small target ${t}`);
}
async function shot(page: Page, name: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${name}: sideways scroll`).toBeLessThanOrEqual(0);
  await accessible(page, name);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${SHOTS}/studio-${name}.png`, fullPage: true });
}

for (const [loc, { s, ui, cases }] of Object.entries(LOCALES)) {
  const m = cases.find((c) => c.id === 'm')! as GeneralCase;
  for (const [vp, size] of Object.entries(VIEWPORTS)) {
    test.describe(`studio, ${loc}, ${vp}`, () => {
      test.use({ viewport: size });
      test.beforeEach(async ({ page }) => {
        found = [];
        await page.addInitScript((l) => localStorage.setItem('cm.practice.locale', l), loc);
      });
      test.afterEach(() => { expect(found, found.join('\n')).toEqual([]); });

      test('case M, from the case file to the self-check, then a copy on this device and print', async ({ page }) => {
        const errors: string[] = [];
        page.on('pageerror', (e) => errors.push(e.message));
        const st = ui.steps;
        const nextStep = async (title: string) => {
          await page.getByRole('button', { name: ui.next, exact: true }).click();
          const h = page.getByRole('heading', { level: 2, name: title, exact: true });
          await expect(h).toBeFocused();
        };

        await page.goto('/practice');
        await page.getByRole('link', { name: s.deliberate.studioLink }).click();
        await expect(page.getByRole('heading', { level: 1, name: ui.heading })).toBeVisible();
        await expect(page.getByRole('heading', { level: 2, name: ui.why.heading })).toBeVisible();
        await shot(page, `${loc}-${vp}-01-index`);

        await page.getByRole('link', { name: `${ui.open}: ${m.title}` }).click();
        await expect(page.getByRole('heading', { level: 1, name: m.title })).toBeVisible();
        await expect(page.getByRole('heading', { level: 2, name: st.file.title })).toBeVisible();
        await expect(page.getByText(ui.stepOf(1, 9))).toBeVisible();
        await shot(page, `${loc}-${vp}-02-file`);

        await nextStep(st.problems.title);
        await page.getByRole('textbox', { name: st.problems.label(1) }).fill(loc === 'en' ? '“It’s probably nothing”: low most evenings.' : '「可能沒什麼」：大部分晚上情緒低落。');
        await shot(page, `${loc}-${vp}-03-problems`);

        await nextStep(st.fivep.title);
        for (const fact of m.facts) {
          await page.getByRole('radiogroup', { name: fact.text }).getByRole('radio', { name: ui.p[fact.p].label, exact: true }).check();
        }
        // Keyboard only: arrow keys move the choice within one fact's group.
        const first = page.getByRole('radiogroup', { name: m.facts[0]!.text });
        await first.getByRole('radio', { name: ui.p.presenting.label, exact: true }).focus();
        await page.keyboard.press('ArrowRight');
        await expect(first.getByRole('radio', { name: ui.p.predisposing.label, exact: true })).toBeChecked();
        await page.keyboard.press('ArrowLeft');
        await expect(first.getByRole('radio', { name: ui.p.presenting.label, exact: true })).toBeChecked();
        await page.getByRole('textbox', { name: st.fivep.addLabel }).fill(loc === 'en' ? 'Brought a careful, colour-coded record' : '帶來一份仔細、用顏色分類的紀錄');
        await page.getByRole('combobox', { name: st.fivep.addP }).selectOption('perpetuating');
        await page.getByRole('button', { name: st.fivep.add }).click();
        await expect(page.getByRole('status')).toHaveText(st.fivep.added(ui.p.perpetuating.label));
        await shot(page, `${loc}-${vp}-04-5p`);

        await nextStep(st.mechanism.title);
        await page.getByRole('textbox', { name: st.mechanism.cycle }).fill(loc === 'en' ? 'Hurt, then “too much for them”, then she hides it and is alone with it.' : '難受，然後「對他們太多」，然後隱藏，一個人帶著它。');
        await page.getByRole('textbox', { name: st.mechanism.disconfirm }).fill(loc === 'en' ? 'Telling K does not lift the evening.' : '告訴 K 之後，晚上沒有好一點。');
        await shot(page, `${loc}-${vp}-05-mechanism`);

        await nextStep(st.culture.title);
        await shot(page, `${loc}-${vp}-06-culture`);
        await nextStep(st.sharing.title);
        await expect(page.getByRole('link', { name: st.sharing.skillLink })).toHaveAttribute('href', '/s/foundations/m/formulation');
        await shot(page, `${loc}-${vp}-07-sharing`);

        await nextStep(st.plan.title);
        await page.getByRole('textbox', { name: `${st.plan.goal(1)}: ${st.plan.goalText}` }).fill(loc === 'en' ? 'Text K one true thing' : '傳一件真實的事給 K');
        await page.getByRole('combobox', { name: `${st.plan.goal(1)}: ${st.plan.part}` }).selectOption('behaviour');
        await page.getByRole('textbox', { name: st.plan.review }).fill(loc === 'en' ? 'Session 10' : '第 10 次會談');
        await shot(page, `${loc}-${vp}-08-plan`);

        await nextStep(st.newinfo.title);
        await expect(page.getByText(m.newInfo.label)).toBeVisible();
        await page.getByRole('textbox', { name: st.newinfo.line }).fill(loc === 'en' ? 'She fears using people up.' : '她害怕把別人用掉。');
        await shot(page, `${loc}-${vp}-09-newinfo`);

        await page.getByRole('button', { name: ui.back, exact: true }).click();
        await expect(page.getByRole('heading', { level: 2, name: st.plan.title })).toBeFocused();
        await expect(page.getByRole('textbox', { name: st.plan.review })).toHaveValue(loc === 'en' ? 'Session 10' : '第 10 次會談');
        await nextStep(st.newinfo.title);

        await nextStep(st.review.title);
        await expect(page.getByText(ui.stepOf(9, 9))).toBeVisible();
        await expect(page.getByRole('region', { name: st.review.model, exact: true })).toContainText(m.model.mechanism);
        await expect(page.getByRole('region', { name: st.review.yours, exact: true })).toContainText(loc === 'en' ? 'She fears using people up.' : '她害怕把別人用掉。');
        await page.getByRole('group', { name: st.review.checkHeading }).getByRole('checkbox').first().check();
        await shot(page, `${loc}-${vp}-10-review`);

        // Nothing is kept until the student asks.
        expect(await page.evaluate(() => localStorage.getItem('cm.practice.studio.v1'))).toBeNull();
        await page.getByRole('button', { name: ui.save }).click();
        await expect(page.getByRole('status')).toHaveText(ui.saved);
        await page.reload();
        await page.getByRole('button', { name: ui.load }).click();
        await expect(page.getByRole('status')).toHaveText(ui.loaded);
        page.once('dialog', (d) => void d.accept());
        await page.getByRole('button', { name: ui.del }).click();
        await expect(page.getByRole('status')).toHaveText(ui.deleted);
        expect(await page.evaluate(() => localStorage.getItem('cm.practice.studio.v1'))).toBeNull();

        // On paper: the student's work, without the buttons or the site's header.
        await page.emulateMedia({ media: 'print' });
        await expect(page.getByRole('button', { name: ui.print })).toBeHidden();
        await expect(page.locator('.studio-print')).toBeVisible();
        await expect(page.locator('.site-header')).toBeHidden();
        await page.pdf({ path: `${SHOTS}/studio-${loc}-${vp}-11-print.pdf` }).catch(() => undefined);
        await page.emulateMedia({ media: 'screen' });
        expect(errors).toEqual([]);
      });

      test('case W has a risk step that asks for all three boxes', async ({ page }) => {
        const w = cases.find((c) => c.id === 'w')!;
        await page.goto('/practice/studio/w');
        await expect(page.getByRole('heading', { level: 1, name: w.title })).toBeVisible();
        await page.getByRole('button', { name: ui.next, exact: true }).click();
        await page.getByRole('button', { name: ui.next, exact: true }).click();
        await expect(page.getByRole('heading', { level: 2, name: ui.steps.risk.title })).toBeFocused();
        await page.getByRole('button', { name: ui.next, exact: true }).click();
        await expect(page.getByRole('alert')).toHaveText(ui.steps.risk.missing);
        await shot(page, `${loc}-${vp}-12-risk`);
      });
    });
  }
}

for (const [loc, { ui, cases }] of Object.entries(LOCALES)) {
  const j = cases.find((c) => c.id === 'j')! as DbtCase;
  test.describe(`studio, DBT case, ${loc}, phone`, () => {
    test.use({ viewport: VIEWPORTS.phone });
    test.beforeEach(async ({ page }) => {
      found = [];
      await page.addInitScript((l) => localStorage.setItem('cm.practice.locale', l), loc);
    });
    test.afterEach(() => { expect(found, found.join('\n')).toEqual([]); });

    test('case J, from the case file to the self-check: risk first, hierarchy, chain in order, solutions, commitment', async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const st = ui.steps;
      const nextStep = async (title: string) => {
        await page.getByRole('button', { name: ui.next, exact: true }).click();
        await expect(page.getByRole('heading', { level: 2, name: title, exact: true })).toBeFocused();
      };
      const name = `${loc}-phone-dbt`;

      await page.goto('/practice/studio');
      await expect(page.getByRole('heading', { level: 2, name: ui.groups.dbt.heading, exact: true })).toBeVisible();
      await page.getByRole('link', { name: `${ui.open}: ${j.title}`, exact: true }).click();
      await expect(page.getByRole('heading', { level: 1, name: j.title })).toBeVisible();
      await expect(page.getByText(ui.stepOf(1, 9))).toBeVisible();
      await expect(page.getByRole('heading', { level: 3, name: ui.evidenceHeading, exact: true })).toBeVisible();
      await shot(page, `${name}-01-file`);

      await nextStep(st.risk.title);
      await page.getByRole('button', { name: ui.next, exact: true }).click();
      await expect(page.getByRole('alert')).toHaveText(st.risk.missing);
      await expect(page.getByRole('textbox', { name: st.risk.risk, exact: true })).toBeFocused();
      for (const k of ['risk', 'protective', 'safety'] as const) await page.getByRole('textbox', { name: st.risk[k], exact: true }).fill(loc === 'en' ? 'Written for the test' : '測試用的文字');
      await shot(page, `${name}-02-risk`);

      await nextStep(st.biosocial.title);
      await page.getByRole('textbox', { name: st.biosocial.sensitivity, exact: true }).fill(loc === 'en' ? 'Feelings come fast and strong' : '感受來得快、來得強');
      await shot(page, `${name}-03-biosocial`);

      await nextStep(st.targets.title);
      for (const target of j.targets) {
        await page.getByRole('radiogroup', { name: target.text, exact: true }).getByRole('radio', { name: ui.levels[target.level].label, exact: true }).check();
      }
      await shot(page, `${name}-04-targets`);

      await nextStep(st.chain.title);
      const second = j.chain.find((x) => x.id === j.chainStart[1])!.text;
      await page.getByRole('button', { name: st.chain.up(second), exact: true }).focus();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('status')).toHaveText(st.chain.moved(second, 1, j.chain.length));
      // At the top, "move up" is disabled, so focus is on the same link's "move down".
      await expect(page.getByRole('button', { name: st.chain.down(second), exact: true })).toBeFocused();
      for (const link of j.chain) {
        await page.getByRole('radiogroup', { name: link.text, exact: true }).getByRole('radio', { name: ui.chainParts[link.part].label, exact: true }).check();
      }
      await shot(page, `${name}-05-chain`);

      await nextStep(st.solutions.title);
      await page.getByRole('combobox', { name: `${st.solutions.entry(1)}: ${st.solutions.link}`, exact: true }).selectOption(j.model.solutions[0]!.link);
      await page.getByRole('combobox', { name: `${st.solutions.entry(1)}: ${st.solutions.skill}`, exact: true }).selectOption('stopFirst');
      await shot(page, `${name}-06-solutions`);

      await nextStep(st.commitment.title);
      await page.getByRole('textbox', { name: st.commitment.step, exact: true }).fill(loc === 'en' ? 'Phone in another room, two weeks' : '手機放到另一個房間，兩星期');
      await shot(page, `${name}-07-commitment`);

      await nextStep(st.newinfo.title);
      await expect(page.getByText(j.newInfo.label, { exact: true })).toBeVisible();
      await shot(page, `${name}-08-newinfo`);

      await nextStep(st.review.title);
      await expect(page.getByText(ui.stepOf(9, 9))).toBeVisible();
      await expect(page.getByRole('region', { name: st.review.model, exact: true })).toContainText(j.risk.model.consult);
      await expect(page.getByRole('region', { name: st.review.yours, exact: true })).toContainText(loc === 'en' ? 'Phone in another room, two weeks' : '手機放到另一個房間，兩星期');
      await page.getByRole('group', { name: st.review.checkHeading }).getByRole('checkbox').first().check();
      await shot(page, `${name}-09-review`);
      expect(await page.evaluate(() => localStorage.getItem('cm.practice.studio.v1'))).toBeNull();
      expect(errors).toEqual([]);
    });
  });
}

test('the normal build has the studio (open to students since 2026-12-17)', async ({ page }) => {
  await page.goto(`${REAL}/practice/studio`);
  await expect(page.getByRole('heading', { level: 1, name: uiEn.heading })).toBeVisible();
});

test('a build with VITE_PRACTICE_STUDIO=false has no studio: the page does not exist', async ({ page }) => {
  await page.goto(`${OFF}/practice/studio/m`);
  await expect(page.getByRole('heading', { name: en.notFound.heading })).toBeVisible();
});

test('a build with VITE_PRACTICE_STUDIO=false carries none of the studio code or case texts', () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
  for (const dir of ['dist-extras-off']) {
    if (!existsSync(dir)) continue;
    for (const f of files(dir).filter((p) => p.endsWith('.js'))) {
      const text = readFileSync(f, 'utf8');
      expect(text, f).not.toContain((casesEn.find((c) => c.id === 'w')! as GeneralCase).model.mechanism.slice(0, 40));
      expect(text, f).not.toContain((casesEn.find((c) => c.id === 'j')! as DbtCase).model.learned.slice(0, 40));
      expect(text, f).not.toContain(uiEn.why.evidence.slice(0, 40));
    }
  }
});
