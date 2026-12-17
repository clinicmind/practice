import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { App } from '../App';
import { LocaleProvider } from '../i18n';
import { en } from '../i18n/en';
import { zhHant } from '../i18n/zh-Hant';
import { createLocalStore } from '../progress/localStore';
import { Mem, buildFixture, serve } from '../test/appHarness';
import { PrologueProvider, prologueFlag } from './PrologueContext';
import { PROLOGUE_KEY, loadPrologue, savePrologue } from './storage';
import { PrologueLetter } from './PrologueLetter';

const p = en.prologue;
let built: string;
beforeAll(async () => { built = await buildFixture('ok-reviewed'); });
let storage: Mem;
beforeEach(() => {
  storage = new Mem();
  localStorage.clear();
  sessionStorage.clear();
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);
  serve(built);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function mount(url: string, prologue: boolean) {
  render(
    <MemoryRouter initialEntries={[url]}>
      <App store={createLocalStore(storage)} storage={storage} prologueEnabled={prologue} />
    </MemoryRouter>,
  );
}

describe('prologueFlag: on unless the build says "false" (owner opened it to students 2026-12-17)', () => {
  test.each([
    [{}, true],
    [{ VITE_PRACTICE_PROLOGUE: '' }, true],
    [{ VITE_PRACTICE_PROLOGUE: 'false' }, false],
    [{ VITE_PRACTICE_PROLOGUE: 'true' }, true],
  ])('%j', (env, expected) => expect(prologueFlag(env)).toBe(expected));
});

describe('with the switch off (what students get today)', () => {
  test('home has no prologue card', async () => {
    mount('/', false);
    await screen.findByRole('heading', { name: 'Foundations (fixture)' });
    expect(screen.queryByRole('link', { name: p.card.start })).not.toBeInTheDocument();
  });
  test('/prologue is a page that does not exist', async () => {
    mount('/prologue', false);
    expect(await screen.findByRole('heading', { name: en.notFound.heading })).toBeInTheDocument();
  });
});

describe('the prologue', () => {
  test('home invites the student to the prologue before the modules', async () => {
    mount('/', true);
    const link = await screen.findByRole('link', { name: p.card.start });
    expect(link).toHaveAttribute('href', '/prologue');
  });

  test('five screens, M’s story one line at a time, three replies, the supervisor’s words, a sentence kept on this device', async () => {
    const user = userEvent.setup();
    mount('/prologue', true);
    // A way out is always there.
    expect(await screen.findByRole('link', { name: p.leave })).toHaveAttribute('href', '/');

    // 1. Pause.
    expect(screen.getByRole('heading', { name: p.pause.heading })).toBeInTheDocument();
    expect(screen.getByText(p.progress(1, 5))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: p.next }));

    // 2. M’s story, revealed one line at a time.
    expect(screen.getByRole('heading', { name: p.story.heading })).toBeInTheDocument();
    expect(screen.getByText(p.story.lines[0])).toBeInTheDocument();
    expect(screen.queryByText(p.story.lines[1])).not.toBeInTheDocument();
    for (let i = 1; i < p.story.lines.length; i++) {
      await user.click(screen.getByRole('button', { name: p.story.more }));
      expect(screen.getByText(p.story.lines[i])).toBeInTheDocument();
    }
    expect(screen.queryByRole('button', { name: p.story.more })).not.toBeInTheDocument();
    expect(screen.getByText(p.story.mSays)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: p.next }));

    // 3. Three replies. What M may take away stays hidden until the student asks.
    expect(screen.getByRole('heading', { name: p.replies.heading })).toBeInTheDocument();
    for (const r of p.replies.items) expect(screen.getByText(r.text)).toBeInTheDocument();
    expect(screen.queryByText(p.replies.items[2].takeaway)).not.toBeInTheDocument();
    await user.click(screen.getAllByRole('checkbox', { name: p.replies.feelings[0] })[0]);
    await user.click(screen.getByRole('button', { name: p.replies.reveal }));
    for (const r of p.replies.items) expect(screen.getByText(r.takeaway)).toBeInTheDocument();
    expect(screen.getByText(p.replies.closing)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: p.next }));

    // 4. The supervisor’s words.
    expect(screen.getByRole('heading', { name: p.weight.heading })).toBeInTheDocument();
    expect(screen.getByText(p.weight.attribution)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: p.next }));

    // 5. A sentence to oneself, kept only on this device.
    expect(screen.getByRole('heading', { name: p.letter.heading })).toBeInTheDocument();
    expect(screen.getByText(p.letter.privacy)).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: p.letter.label }), 'Slow down and listen.');
    await user.click(screen.getByRole('button', { name: p.letter.finish }));
    expect(await screen.findByRole('heading', { name: 'Foundations (fixture)' })).toBeInTheDocument();
    const saved = loadPrologue(storage);
    expect(saved?.note).toBe('Slow down and listen.');
    expect(saved?.completedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    // Afterwards, the card is a quiet way back.
    expect(screen.getByRole('link', { name: p.card.again })).toHaveAttribute('href', '/prologue');
  });

  test('the student can go back a screen, and writing nothing is fine', async () => {
    const user = userEvent.setup();
    mount('/prologue', true);
    await user.click(await screen.findByRole('button', { name: p.next }));
    await user.click(screen.getByRole('button', { name: p.back }));
    expect(screen.getByRole('heading', { name: p.pause.heading })).toBeInTheDocument();
    for (let i = 0; i < 4; i++) {
      while (screen.queryByRole('button', { name: p.story.more })) await user.click(screen.getByRole('button', { name: p.story.more }));
      await user.click(screen.getByRole('button', { name: p.next }));
    }
    await user.click(screen.getByRole('button', { name: p.letter.finish }));
    await screen.findByRole('heading', { name: 'Foundations (fixture)' });
    expect(loadPrologue(storage)?.note).toBe('');
  });
});

describe('the prologue’s pictures', () => {
  const art = (name: string) => document.querySelector(`img[src^="/img/${name}-"]`);
  test('the home card, the pause, the supervisor’s words and the letter each have their own picture', async () => {
    const user = userEvent.setup();
    mount('/', true);
    await screen.findByRole('link', { name: p.card.start });
    expect(art('prologue-hero')).not.toBeNull();
    await user.click(screen.getByRole('link', { name: p.card.start }));
    expect(await screen.findByRole('heading', { name: p.pause.heading })).toBeInTheDocument();
    expect(art('prologue-voice')).not.toBeNull();
    await user.click(screen.getByRole('button', { name: p.next }));
    // M’s story and the three replies are read without a picture beside them.
    expect(document.querySelector('.prologue-screen img')).toBeNull();
    while (screen.queryByRole('button', { name: p.story.more })) await user.click(screen.getByRole('button', { name: p.story.more }));
    await user.click(screen.getByRole('button', { name: p.next }));
    expect(document.querySelector('.prologue-screen img')).toBeNull();
    await user.click(screen.getByRole('button', { name: p.next }));
    expect(screen.getByRole('heading', { name: p.weight.heading })).toBeInTheDocument();
    expect(art('prologue-hero')).not.toBeNull();
    await user.click(screen.getByRole('button', { name: p.next }));
    expect(screen.getByRole('heading', { name: p.letter.heading })).toBeInTheDocument();
    expect(art('prologue-letter')).not.toBeNull();
    // They sit beside text that says the same, so a screen reader skips them.
    for (const img of document.querySelectorAll('img.illustration')) expect(img.getAttribute('alt')).toBe('');
  });
});

describe('storage', () => {
  test('a damaged record reads as no record', () => {
    storage.setItem(PROLOGUE_KEY, '{not json');
    expect(loadPrologue(storage)).toBeNull();
  });
  test('the sentence is kept short and trimmed', () => {
    savePrologue({ completedAt: '2026-12-15T00:00:00.000Z', note: `  ${'a'.repeat(600)}  ` }, storage);
    expect(loadPrologue(storage)?.note.length).toBe(500);
  });
});

describe('the sentence comes back at the last module', () => {
  function letter(slug: string, enabled = true) {
    return render(
      <MemoryRouter>
        <LocaleProvider>
          <PrologueProvider enabled={enabled}>
            <PrologueLetter slug={slug} storage={storage} />
          </PrologueProvider>
        </LocaleProvider>
      </MemoryRouter>,
    );
  }
  beforeEach(() => savePrologue({ completedAt: '2026-12-15T00:00:00.000Z', note: 'Slow down and listen.' }, storage));
  test('shown on the termination reflection', () => {
    letter('termination');
    expect(screen.getByText('Slow down and listen.')).toBeInTheDocument();
    expect(screen.getByText(p.letter.returnHeading)).toBeInTheDocument();
  });
  test.each([['intake', true], ['termination', false]])('not shown for %s with switch %s', (slug, enabled) => {
    letter(slug, enabled);
    expect(screen.queryByText('Slow down and listen.')).not.toBeInTheDocument();
  });
  test('not shown when the student wrote nothing', () => {
    savePrologue({ completedAt: '2026-12-15T00:00:00.000Z', note: '' }, storage);
    letter('termination');
    expect(screen.queryByText(p.letter.returnHeading)).not.toBeInTheDocument();
  });
});

test('both languages have the same prologue shape', () => {
  expect(zhHant.prologue.story.lines.length).toBe(en.prologue.story.lines.length);
  expect(zhHant.prologue.replies.items.length).toBe(3);
  expect(zhHant.prologue.replies.feelings.length).toBe(en.prologue.replies.feelings.length);
});
