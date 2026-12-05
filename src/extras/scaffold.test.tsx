import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { DrillCard } from '../components/DrillCard';
import type { Drill, Model } from '../content/schema';
import { en } from '../i18n/en';
import { zhHant } from '../i18n/zh-Hant';
import { LocaleProvider } from '../i18n';
import { ExtrasProvider } from './ExtrasContext';

// All text is fictional.
const x = en.practiceExtras;
const mk = (level: Drill['level']): Drill => ({
  id: `intake-${level[0]}01`, level, skill: 'open-question', context: 'First session.',
  client: "I'm not sure where to start.", criteria: ['Asks an open question', 'Stays brief', 'Invites the client'],
});
const model: Model = { model_response: 'MODEL TEXT', why: 'WHY TEXT', avoid: 'AVOID TEXT' };
const other: { locale: 'en' | 'zh-Hant'; model: Model } = { locale: 'zh-Hant', model: { model_response: '另一個語言的示範', why: '另一個原因', avoid: '另一個要避免的' } };

function setup(level: Drill['level'], o: { extras?: boolean; locale?: 'en' | 'zh-Hant'; getOtherModel?: () => Promise<typeof other | null> } = {}) {
  const user = userEvent.setup();
  render(
    <LocaleProvider initial={o.locale ?? 'en'}>
      <ExtrasProvider enabled={o.extras ?? true}>
        <DrillCard drill={mk(level)} attempts={[]} onSubmit={async () => {}} getModel={async () => model} getOtherModel={o.getOtherModel} />
      </ExtrasProvider>
    </LocaleProvider>,
  );
  return user;
}
const CRITERION = /asks an open question/i;

describe('fading support: criteria while writing', () => {
  test('level 1 (easy): the three criteria are listed while writing', async () => {
    setup('easy');
    const list = await screen.findByRole('list', { name: x.scaffold.heading });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: x.scaffold.show })).not.toBeInTheDocument();
  });
  test.each(['medium', 'hard'] as const)('level %s: criteria start folded and open with the button', async (level) => {
    const user = setup(level);
    const btn = await screen.findByRole('button', { name: x.scaffold.show });
    expect(screen.queryByText(CRITERION)).not.toBeInTheDocument();
    expect(btn).toHaveAttribute('aria-expanded', 'false');
    await user.click(btn);
    expect(screen.getByText(CRITERION)).toBeVisible();
    expect(screen.getByRole('button', { name: x.scaffold.hide })).toHaveAttribute('aria-expanded', 'true');
    await user.click(screen.getByRole('button', { name: x.scaffold.hide }));
    expect(screen.queryByText(CRITERION)).not.toBeInTheDocument();
  });
  test('the self-check always shows the criteria, at every level', async () => {
    const user = setup('hard');
    await screen.findByRole('button', { name: x.scaffold.show });
    await user.type(screen.getByRole('textbox', { name: /your response/i }), 'A response that is long enough.');
    await user.click(screen.getByRole('button', { name: /submit response/i }));
    expect(screen.getByRole('checkbox', { name: CRITERION })).toBeVisible();
    expect(screen.queryByRole('button', { name: x.scaffold.show })).not.toBeInTheDocument();
  });
  test('with the extras off nothing is added while writing', () => {
    setup('easy', { extras: false });
    expect(screen.queryByText(CRITERION)).not.toBeInTheDocument();
    setup('hard', { extras: false });
    expect(screen.queryByRole('button', { name: x.scaffold.show })).not.toBeInTheDocument();
  });
  test('Traditional Chinese labels', async () => {
    setup('medium', { locale: 'zh-Hant' });
    expect(await screen.findByRole('button', { name: zhHant.practiceExtras.scaffold.show })).toBeInTheDocument();
    expect(zhHant.practiceExtras.scaffold.show).toBe('顯示標準');
  });
});

async function reveal(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByRole('textbox', { name: /your response/i }), 'A response that is long enough.');
  await user.click(screen.getByRole('button', { name: /submit response/i }));
  await user.click(screen.getByRole('button', { name: /save self-check/i }));
  await screen.findByText('MODEL TEXT');
}

describe('compare with the example in the other language', () => {
  test('a button after the example is shown; it shows and hides the other example', async () => {
    const getOtherModel = vi.fn(async () => other);
    const user = setup('easy', { getOtherModel });
    expect(getOtherModel).not.toHaveBeenCalled(); // nothing is fetched before the student has answered
    await reveal(user);
    const btn = await screen.findByRole('button', { name: x.otherModel.compareZh });
    expect(screen.queryByText('另一個語言的示範')).not.toBeInTheDocument();
    await user.click(btn);
    const region = screen.getByRole('region', { name: x.otherModel.headingZh });
    expect(region).toHaveAttribute('lang', 'zh-Hant');
    expect(within(region).getByText('另一個語言的示範')).toBeVisible();
    expect(screen.getByText('MODEL TEXT')).toBeVisible(); // the first example stays
    await user.click(screen.getByRole('button', { name: x.otherModel.hide }));
    expect(screen.queryByText('另一個語言的示範')).not.toBeInTheDocument();
  });
  test('the English comparison is labelled for English', async () => {
    const user = setup('easy', { locale: 'zh-Hant', getOtherModel: async () => ({ ...other, locale: 'en' }) });
    await user.type(screen.getByRole('textbox', { name: '你的回應' }), '我聽到你說不知道從哪裡開始，想先聽你說。');
    await user.click(screen.getByRole('button', { name: '送出回應' }));
    await user.click(screen.getByRole('button', { name: '儲存自我檢核' }));
    expect(await screen.findByRole('button', { name: '對照英文示範' })).toBeInTheDocument();
    expect(zhHant.practiceExtras.otherModel.compareEn).toBe('對照英文示範');
    expect(zhHant.practiceExtras.otherModel.compareZh).toBe('對照繁中示範');
  });
  test.each([['no other-language version', async () => null], ['a failed load', async () => { throw new Error('x'); }]])('%s: no button, no error', async (_n, getOtherModel) => {
    const user = setup('easy', { getOtherModel: getOtherModel as () => Promise<null> });
    await reveal(user);
    expect(screen.queryByRole('button', { name: /compare|對照/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
  test('extras off: never fetched, no button', async () => {
    const getOtherModel = vi.fn(async () => other);
    const user = setup('easy', { extras: false, getOtherModel });
    await reveal(user);
    expect(getOtherModel).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: x.otherModel.compareZh })).not.toBeInTheDocument();
  });
});
