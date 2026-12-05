import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { App } from '../App';
import { resetContentCache } from '../content/client';
import { LOCALE_KEY } from '../i18n';
import { en } from '../i18n/en';
import { zhHant } from '../i18n/zh-Hant';
import { createLocalStore } from '../progress/localStore';
import { Mem, buildFixture, serve } from '../test/appHarness';

// Fixture content (fictional): intake has a reviewed zh-Hant version; alliance has a zh-Hant version that is NOT reviewed.
let built: string;
beforeAll(async () => { built = await buildFixture('ok-reviewed'); });
let storage: Mem;
beforeEach(() => {
  storage = new Mem();
  localStorage.clear();
  sessionStorage.clear();
  resetContentCache();
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);
  serve(built);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

async function mountAt(url: string) {
  const store = createLocalStore(storage);
  await store.saveDecision({ sessionId: 'intake-s1', decisionId: 'd1', optionId: 'a' });
  await store.saveDecision({ sessionId: 'intake-s1', decisionId: 'd2', response: 'x' });
  render(<MemoryRouter initialEntries={[url]}><App store={store} storage={storage} extrasEnabled /></MemoryRouter>);
}
async function answer(user: ReturnType<typeof userEvent.setup>, text: string, labels: { box: string; submit: string; save: string }) {
  await user.type(await screen.findByRole('textbox', { name: labels.box }), text);
  await user.click(screen.getByRole('button', { name: labels.submit }));
  const boxes = screen.getAllByRole('checkbox');
  await user.click(boxes[0]);
  await user.click(boxes[1]);
  await user.click(screen.getByRole('button', { name: labels.save }));
}
const EN = { box: 'Your response', submit: 'Submit response', save: 'Save self-check' };
const ZH = { box: '你的回應', submit: '送出回應', save: '儲存自我檢核' };

describe('compare with the other language, on the real practice page', () => {
  test('English page: the reviewed Chinese example is offered and shown', async () => {
    const user = userEvent.setup();
    await mountAt('/s/foundations/m/intake/drills/easy');
    await answer(user, 'A response that is long enough.', EN);
    await screen.findByText('Fixture demonstration for intake-e01.');
    await user.click(await screen.findByRole('button', { name: en.practiceExtras.otherModel.compareZh }));
    const region = screen.getByRole('region', { name: en.practiceExtras.otherModel.headingZh });
    expect(within(region).getByText('測試用示範回應（intake-e01）。')).toBeVisible();
  });
  test('Chinese page: the English example is offered and shown', async () => {
    localStorage.setItem(LOCALE_KEY, 'zh-Hant');
    const user = userEvent.setup();
    await mountAt('/s/foundations/m/intake/drills/easy');
    await answer(user, '我聽到你說不知道從哪裡開始，想先聽你說。', ZH);
    await screen.findByText('測試用示範回應（intake-e01）。');
    await user.click(await screen.findByRole('button', { name: zhHant.practiceExtras.otherModel.compareEn }));
    const region = screen.getByRole('region', { name: zhHant.practiceExtras.otherModel.headingEn });
    expect(within(region).getByText('Fixture demonstration for intake-e01.')).toBeVisible();
  });
  test('a Chinese answer of 14 characters is counted as met', async () => {
    localStorage.setItem(LOCALE_KEY, 'zh-Hant');
    const user = userEvent.setup();
    await mountAt('/s/foundations/m/intake/drills/easy');
    await answer(user, '我聽到你說你很累，所以想先停一下。', ZH);
    expect(await screen.findByText(zhHant.drill.met)).toBeVisible();
  });
  test('the Chinese version is not offered when it is not reviewed', async () => {
    const user = userEvent.setup();
    await mountAt('/s/foundations/m/alliance/drills/easy');
    await answer(user, 'A response that is long enough.', EN);
    await screen.findByText('Fixture demonstration for alliance-e01.');
    await new Promise((r) => setTimeout(r, 100));
    expect(screen.queryByRole('button', { name: en.practiceExtras.otherModel.compareZh })).not.toBeInTheDocument();
  });
});
