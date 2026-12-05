import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { defaultAiClient } from '../ai/AiContext';
import { en } from '../i18n/en';
import { LocaleProvider } from '../i18n';
import { zhHant } from '../i18n/zh-Hant';
import { buildFixture, renderCloud, serve } from '../test/appHarness';
import { createFakeDb } from '../test/fakeDb';
import { createFakeBackend } from '../test/fakeSupabase';
import { SUP, seedCohort } from '../test/seedCohort';
import { AiManualPanel } from './AiManualPanel';
import { KEY } from './storage';
import { CALIBRATION } from './samples';

const t = en.aiManual;
const ui = (locale: 'en' | 'zh-Hant' = 'en') => (
  <LocaleProvider initial={locale}><AiManualPanel /></LocaleProvider>
);
function setup(locale: 'en' | 'zh-Hant' = 'en') {
  return { user: userEvent.setup(), ...render(ui(locale)) };
}
const boxFor = (id: string) => screen.getByRole('checkbox', { name: new RegExp(`^${id}\\b`) });
/** Paste without typing every character (the reply can be long). */
async function paste(user: ReturnType<typeof userEvent.setup>, box: HTMLElement, text: string) {
  await user.click(box);
  await user.paste(text);
}
const reply = (ids: string[], mets: boolean[] = [true, true, false]) =>
  JSON.stringify({
    results: ids.map((id) => {
      const s = CALIBRATION.find((x) => x.id === id)!;
      return { id, criteria: mets.map((met) => ({ met, evidence: met ? s.answer.slice(0, 6) : '' })) };
    }),
  });

beforeEach(() => localStorage.clear());

describe('the panel', () => {
  test('says plainly what it is, and warns about the training setting', () => {
    setup();
    expect(screen.getByRole('heading', { name: t.heading })).toBeInTheDocument();
    expect(screen.getByText(t.trainingWarning)).toBeInTheDocument();
    expect(screen.getByText(t.inventedNote)).toBeInTheDocument();
  });

  test('lists the 24 invented answers, none chosen, and the prompt button waits for a choice', () => {
    setup();
    expect(screen.getAllByRole('checkbox')).toHaveLength(24);
    for (const c of screen.getAllByRole('checkbox')) expect(c).not.toBeChecked();
    expect(screen.getByRole('button', { name: t.makePrompt })).toBeDisabled();
    expect(screen.queryByRole('textbox', { name: t.promptLabel })).not.toBeInTheDocument();
  });

  test('select all and clear work', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: t.selectAll }));
    expect(screen.getAllByRole('checkbox').every((c) => (c as HTMLInputElement).checked)).toBe(true);
    expect(screen.getByText(t.chosen(24, 24))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t.selectNone }));
    expect(screen.getAllByRole('checkbox').some((c) => (c as HTMLInputElement).checked)).toBe(false);
  });

  test('makes a prompt from the chosen samples only, and copies it', async () => {
    const { user } = setup();
    await user.click(boxFor('cal-intake-pass-en'));
    await user.click(boxFor('cal-alliance-fail-zh'));
    await user.click(screen.getByRole('button', { name: t.makePrompt }));
    const box = screen.getByRole('textbox', { name: t.promptLabel }) as HTMLTextAreaElement;
    expect(box).toHaveAttribute('readonly');
    expect(box.value).toContain('cal-intake-pass-en');
    expect(box.value).toContain('cal-alliance-fail-zh');
    expect(box.value).not.toContain('cal-intake-fail-en');
    await user.click(screen.getByRole('button', { name: t.copy }));
    expect(await navigator.clipboard.readText()).toBe(box.value);
    expect(screen.getByRole('status')).toHaveTextContent(t.copied);
  });

  test('no real student text can get in: a stored attempt and progress are never read', async () => {
    const SENTINEL = 'SENTINEL-real-student-answer-91827';
    localStorage.setItem('cm.practice.attempts', JSON.stringify([{ id: 'a1', itemId: 'intake-e01', response: SENTINEL }]));
    localStorage.setItem('cm.practice.progress', SENTINEL);
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: t.selectAll }));
    await user.click(screen.getByRole('button', { name: t.makePrompt }));
    const box = screen.getByRole('textbox', { name: t.promptLabel }) as HTMLTextAreaElement;
    expect(box.value).not.toContain(SENTINEL);
    expect(box.value).toContain('cal-formulation-borderline-zh');
  });

  test('a good reply is compared with the drafts, saved here, and the saved copy has no answer text', async () => {
    const { user } = setup();
    const ids = ['cal-alliance-pass-zh', 'cal-intake-pass-en']; // the batch keeps the list's order (modules A to Z)
    for (const id of ids) await user.click(boxFor(id));
    await user.click(screen.getByRole('button', { name: t.makePrompt }));
    await paste(user, screen.getByRole('textbox', { name: t.replyLabel }), '```json\n' + reply(ids) + '\n```');
    await user.click(screen.getByRole('button', { name: t.check }));
    const heading = await screen.findByRole('heading', { name: t.resultHeading });
    const region = heading.closest('section')!;
    // intake-pass drafted [T,T,T]; reply [T,T,F]: criterion 3 differs. alliance-pass the same. 4 of 6 agree.
    expect(within(region).getByText(t.overall(4, 6, 67))).toBeInTheDocument();
    expect(within(region).getByText(t.perCriterion(3, 0, 2, 0))).toBeInTheDocument();
    expect(within(region).getByText(t.pilotNote(6))).toBeInTheDocument();
    expect(within(region).getByText(t.direction(0, 2))).toBeInTheDocument();
    expect(within(region).getByText(/kappa/i)).toBeInTheDocument();
    const saved = JSON.parse(localStorage.getItem(KEY)!);
    expect(saved.batch).toEqual(ids);
    expect(Object.keys(saved.result.results)).toEqual(ids);
    const text = localStorage.getItem(KEY)!;
    for (const id of ids) expect(text).not.toContain(CALIBRATION.find((s) => s.id === id)!.client);
  });

  test('a bad reply saves nothing and says in plain words what is wrong, all of it', async () => {
    const { user } = setup();
    const ids = ['cal-intake-pass-en', 'cal-alliance-pass-zh'];
    for (const id of ids) await user.click(boxFor(id));
    await user.click(screen.getByRole('button', { name: t.makePrompt }));
    const bad = JSON.stringify({ results: [
      { id: 'cal-intake-pass-en', criteria: [{ met: true, evidence: 'words not in the answer' }, { met: false, evidence: '' }, { met: false, evidence: '' }] },
    ] });
    await paste(user, screen.getByRole('textbox', { name: t.replyLabel }), bad);
    await user.click(screen.getByRole('button', { name: t.check }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(t.problemsHeading);
    expect(alert).toHaveTextContent(t.problems.evidence_not_in_answer('cal-intake-pass-en', 1, 'words not in the answer'));
    expect(alert).toHaveTextContent(t.problems.missing_id('cal-alliance-pass-zh'));
    expect(screen.queryByRole('heading', { name: t.resultHeading })).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(KEY)!).result).toBeUndefined();
  });

  test('a reply that is not JSON gets the plain not-JSON message', async () => {
    const { user } = setup();
    await user.click(boxFor('cal-intake-pass-en'));
    await user.click(screen.getByRole('button', { name: t.makePrompt }));
    await paste(user, screen.getByRole('textbox', { name: t.replyLabel }), 'I am sorry, I cannot do that.');
    await user.click(screen.getByRole('button', { name: t.check }));
    expect(await screen.findByRole('alert')).toHaveTextContent(t.problems.not_json());
  });

  test('step 3 asks for a prompt first when there is no batch', () => {
    setup();
    expect(screen.getByText(t.noBatch)).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: t.replyLabel })).not.toBeInTheDocument();
  });

  test('a saved result comes back after a reload; clearing removes it', async () => {
    const first = setup();
    const ids = ['cal-intake-pass-en'];
    await first.user.click(boxFor(ids[0]!));
    await first.user.click(screen.getByRole('button', { name: t.makePrompt }));
    await paste(first.user, screen.getByRole('textbox', { name: t.replyLabel }), reply(ids));
    await first.user.click(screen.getByRole('button', { name: t.check }));
    await screen.findByRole('heading', { name: t.resultHeading });
    first.unmount();

    const { user } = setup();
    expect(await screen.findByRole('heading', { name: t.resultHeading })).toBeInTheDocument();
    expect(screen.getByText(t.savedNote)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t.clear }));
    expect(screen.queryByRole('heading', { name: t.resultHeading })).not.toBeInTheDocument();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  test('the result table marks cells that differ, with words and not only colour', async () => {
    const { user } = setup();
    const ids = ['cal-intake-pass-en'];
    await user.click(boxFor(ids[0]!));
    await user.click(screen.getByRole('button', { name: t.makePrompt }));
    await paste(user, screen.getByRole('textbox', { name: t.replyLabel }), reply(ids));
    await user.click(screen.getByRole('button', { name: t.check }));
    const table = await screen.findByRole('table', { name: t.tableCaption });
    const cells = within(table).getAllByRole('cell');
    expect(cells[0]).toHaveTextContent('cal-intake-pass-en');
    expect(cells[3]).toHaveTextContent(t.differs); // criterion 3: drafted met, reply not met
    expect(cells[1]).not.toHaveTextContent(t.differs);
  });

  test('shows in Traditional Chinese', () => {
    setup('zh-Hant');
    expect(screen.getByRole('heading', { name: zhHant.aiManual.heading })).toBeInTheDocument();
    expect(screen.getByText(zhHant.aiManual.trainingWarning)).toBeInTheDocument();
  });
});

describe('where it sits: the supervisor page, behind the AI switch', () => {
  let built = '';
  beforeAll(async () => { built = await buildFixture('ok-reviewed'); });
  afterEach(() => vi.unstubAllGlobals());
  const open = () => {
    sessionStorage.clear();
    serve(built);
    const db = createFakeDb();
    seedCohort(db);
    return createFakeBackend({ userId: SUP, db });
  };

  test('AI switch on: the supervisor page shows it', async () => {
    renderCloud('/supervisor', open(), { aiEnabled: true, aiClient: defaultAiClient });
    expect(await screen.findByRole('heading', { name: t.heading })).toBeInTheDocument();
  });

  test('AI switch off: the supervisor page does not show it and loads nothing of it', async () => {
    renderCloud('/supervisor', open());
    await screen.findByRole('table', { name: en.supervisor.progressCaption('Spring cohort') });
    await waitFor(() => expect(screen.queryByRole('heading', { name: t.heading })).not.toBeInTheDocument());
  });
});
