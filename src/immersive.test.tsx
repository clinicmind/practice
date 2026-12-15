import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { App } from './App';
import { createAmbienceController } from './ambience/controller';
import { PREFS_KEY } from './ambience/prefs';
import type { AmbienceEngine } from './ambience/types';
import { GUEST_KEY } from './auth/guest';
import { en } from './i18n/en';
import { zhHant } from './i18n/zh-Hant';
import { createLocalStore } from './progress/localStore';
import { Mem, PathSpy, buildFixture, serve, spy } from './test/appHarness';
import { createFakeBackend } from './test/fakeSupabase';

// Sound, focus mode and page changes, on the fixture course. A stand-in engine stands for the speakers. All text is fictional.
let built: string;
beforeAll(async () => { built = await buildFixture('ok-reviewed'); });
let storage: Mem;
let prefs: Mem;
let calls: string[];
let contexts: number;

function makeController(saved?: unknown) {
  calls = [];
  contexts = 0;
  prefs = new Mem();
  if (saved) prefs.setItem(PREFS_KEY, JSON.stringify(saved));
  const engine: AmbienceEngine = {
    start: (s) => { calls.push(`start:${s}`); },
    setScene: (s) => { calls.push(`scene:${s}`); },
    setVolume: (v) => { calls.push(`volume:${v}`); },
    setDucked: (d) => { calls.push(`ducked:${d}`); },
    fadeOut: () => { calls.push('fadeOut'); return Promise.resolve(); },
    chime: () => { calls.push('chime'); return true; },
    planUntil() {}, dispose() {},
    getState: () => ({ running: true, scene: 'room', volume: 0.25, ducked: false }),
  };
  return createAmbienceController({
    storage: prefs, doc: document,
    createContext: () => { contexts++; return {} as AudioContext; },
    loadEngine: async () => ({ createEngine: () => engine }),
  });
}

beforeEach(() => {
  storage = new Mem();
  localStorage.clear();
  sessionStorage.clear();
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);
  serve(built);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); delete (document as unknown as Record<string, unknown>).startViewTransition; });

const mount = (url: string, controller = makeController(), opts: { guest?: boolean } = {}) => {
  if (opts.guest) storage.setItem(GUEST_KEY, 'on');
  const r = render(
    <MemoryRouter initialEntries={[url]}>
      <App store={createLocalStore(storage)} storage={storage} extrasEnabled ambience={controller} backend={opts.guest ? createFakeBackend().backend : undefined} />
      <PathSpy />
    </MemoryRouter>,
  );
  return { ...r, controller };
};
const soundButton = () => screen.getByRole('button', { name: en.ambience.label });

describe('the sound button', () => {
  test('is on practice pages, off by default, and makes no AudioContext until it is pressed', async () => {
    mount('/');
    await screen.findByRole('heading', { level: 1 });
    expect(soundButton()).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText(en.ambience.hint)).toBeVisible();
    expect(contexts).toBe(0);
    expect(calls).toEqual([]);
  });

  test('one press makes one context, starts the stage soundscape, and the hint goes away for good', async () => {
    const user = userEvent.setup();
    const { controller } = mount('/s/foundations');
    await screen.findByRole('heading', { level: 1 });
    await user.click(soundButton());
    expect(contexts).toBe(1);
    await waitFor(() => expect(soundButton()).toHaveAttribute('aria-pressed', 'true'));
    expect(calls).toContain('start:room');
    expect(screen.queryByText(en.ambience.hint)).toBeNull();
    expect(JSON.parse(prefs.getItem(PREFS_KEY)!)).toMatchObject({ on: true, hintSeen: true });
    await user.click(soundButton());
    await waitFor(() => expect(soundButton()).toHaveAttribute('aria-pressed', 'false'));
    expect(calls).toContain('fadeOut');
    expect(controller.getState().prefs.on).toBe(false);
  });

  test('the settings panel: three soundscapes, a volume slider, and Escape puts focus back on its button', async () => {
    const user = userEvent.setup();
    const { controller } = mount('/');
    await screen.findByRole('heading', { level: 1 });
    const opener = screen.getByRole('button', { name: en.ambience.options });
    expect(opener).toHaveAttribute('aria-expanded', 'false');
    await user.click(opener);
    expect(opener).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByRole('radio', { name: new RegExp(en.ambience.scene.room.name) })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: new RegExp(en.ambience.scene.garden.name) }));
    expect(controller.getState().prefs.scene).toBe('garden');
    expect(contexts).toBe(0); // choosing a soundscape does not start sound
    const slider = screen.getByRole('slider', { name: en.ambience.volume });
    expect(slider).toHaveAttribute('aria-valuetext', en.ambience.volumeValue(42));
    expect(screen.getByText(en.ambience.note)).toBeVisible();
    await user.keyboard('{Escape}');
    expect(opener).toHaveAttribute('aria-expanded', 'false');
    expect(opener).toHaveFocus();
  });

  test('after a reload the choice is kept but nothing plays until the learner presses', async () => {
    const user = userEvent.setup();
    mount('/', makeController({ on: true, scene: 'rain', volume: 0.3, hintSeen: true }));
    await screen.findByRole('heading', { level: 1 });
    expect(soundButton()).toHaveAttribute('aria-pressed', 'false');
    expect(soundButton()).toHaveAccessibleDescription(en.ambience.resume);
    expect(contexts).toBe(0);
    await user.click(soundButton());
    await waitFor(() => expect(calls).toContain('start:rain'));
  });

  test('the first-time hint waits while another notice (self-study) is showing', async () => {
    mount('/', makeController(), { guest: true });
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByRole('button', { name: en.ambience.label })).toBeVisible();
    expect(screen.queryByText(en.ambience.hint)).toBeNull();
    expect(screen.getByRole('note')).toBeVisible(); // the self-study notice is the one note
  });

  test('is not on the sign-in page', async () => {
    mount('/login', makeController(), { guest: true });
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('button', { name: en.ambience.label })).toBeNull();
    expect(screen.queryByRole('button', { name: en.ambience.options })).toBeNull();
  });

  test('speaks Traditional Chinese', async () => {
    localStorage.setItem('cm.practice.locale', 'zh-Hant');
    mount('/');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByRole('button', { name: zhHant.ambience.label })).toBeVisible();
    expect(screen.getByRole('button', { name: zhHant.ambience.options })).toBeVisible();
  });
});

describe('focus mode', () => {
  const shell = () => document.querySelector('.shell')!;

  test('the Focus button is on the walkthrough and the questions, not on the module page', async () => {
    const { unmount } = mount('/m/intake');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('button', { name: en.focusMode.label })).toBeNull();
    unmount();
    mount('/m/intake/drills/easy');
    await screen.findByRole('textbox', { name: /your response/i });
    expect(screen.getByRole('button', { name: en.focusMode.label })).toHaveAttribute('aria-pressed', 'false');
  });

  test('turns on and off with the button, and Escape leaves it and puts focus back on the button', async () => {
    const user = userEvent.setup();
    mount('/m/intake/drills/easy');
    await screen.findByRole('textbox', { name: /your response/i });
    const btn = screen.getByRole('button', { name: en.focusMode.label });
    await user.click(btn);
    expect(btn).toHaveAttribute('aria-pressed', 'true');
    expect(btn).toHaveTextContent(en.focusMode.exit);
    expect(shell()).toHaveClass('focus-mode');
    expect(document.documentElement.dataset.focus).toBe('on');
    expect(screen.getByText(en.focusMode.exitHint)).toBeVisible();
    await user.click(btn);
    expect(shell()).not.toHaveClass('focus-mode');
    await user.click(btn);
    await user.keyboard('{Escape}');
    expect(shell()).not.toHaveClass('focus-mode');
    expect(btn).toHaveAttribute('aria-pressed', 'false');
    expect(btn).toHaveFocus();
    expect(btn).toHaveTextContent(en.focusMode.label);
  });

  test('Escape closes the sound panel first and only the next one leaves focus mode', async () => {
    const user = userEvent.setup();
    mount('/m/intake/drills/easy');
    await screen.findByRole('textbox', { name: /your response/i });
    await user.click(screen.getByRole('button', { name: en.focusMode.label }));
    await user.click(screen.getByRole('button', { name: en.ambience.options }));
    await user.keyboard('{Escape}');
    expect(shell()).toHaveClass('focus-mode');
    await user.keyboard('{Escape}');
    expect(shell()).not.toHaveClass('focus-mode');
  });

  test('is not remembered: a fresh page starts without it', async () => {
    const user = userEvent.setup();
    const first = mount('/m/intake/drills/easy');
    await screen.findByRole('textbox', { name: /your response/i });
    await user.click(screen.getByRole('button', { name: en.focusMode.label }));
    first.unmount();
    mount('/m/intake/drills/easy');
    await screen.findByRole('textbox', { name: /your response/i });
    expect(shell()).not.toHaveClass('focus-mode');
  });
});

describe('page changes', () => {
  function stubTransition() {
    const spyFn = vi.fn((cb: () => Promise<void> | void) => { void cb(); return {}; });
    (document as unknown as Record<string, unknown>).startViewTransition = spyFn;
    return spyFn;
  }
  const motion = (reduce: boolean) => vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduce && q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} }));

  test('following a link in the app goes through a view transition', async () => {
    const user = userEvent.setup();
    motion(false);
    const t = stubTransition();
    mount('/');
    await user.click(await screen.findByRole('link', { name: /Intake \(fixture\)/ }));
    expect(t).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(spy.path).toBe('/s/foundations/m/intake'));
  });

  test('with reduced motion there is no transition, and the link still works', async () => {
    const user = userEvent.setup();
    motion(true);
    const t = stubTransition();
    mount('/');
    await user.click(await screen.findByRole('link', { name: /Intake \(fixture\)/ }));
    expect(t).not.toHaveBeenCalled();
    await waitFor(() => expect(spy.path).toBe('/s/foundations/m/intake'));
  });

  test('in a browser without the API the link just works', async () => {
    const user = userEvent.setup();
    motion(false);
    mount('/');
    await user.click(await screen.findByRole('link', { name: /Intake \(fixture\)/ }));
    await waitFor(() => expect(spy.path).toBe('/s/foundations/m/intake'));
  });

  test('a link that carries state is left to the router', async () => {
    motion(false);
    const t = stubTransition();
    mount('/login', makeController(), { guest: true });
    await screen.findByRole('heading', { level: 1 });
    expect(t).not.toHaveBeenCalled();
  });
});

describe('finishing a level', () => {
  async function finishEasy(controller: ReturnType<typeof makeController>) {
    const user = userEvent.setup();
    const store = createLocalStore(storage);
    for (let i = 1; i <= 10; i++) await store.saveAttempt({ itemId: `intake-e${String(i).padStart(2, '0')}`, response: 'I would reflect the worry and ask what it is like to carry it.', criteriaMet: [true, true, false] });
    render(
      <MemoryRouter initialEntries={['/m/intake/drills/easy']}>
        <App store={store} storage={storage} extrasEnabled ambience={controller} />
      </MemoryRouter>,
    );
    await screen.findByRole('textbox', { name: /your response/i });
    return user;
  }
  const nextAll = async (user: ReturnType<typeof userEvent.setup>) => {
    for (let i = 0; i < 10; i++) await user.click(await screen.findByRole('button', { name: en.drill.next }));
    await screen.findByText(en.drillsPage.levelDone);
  };

  test('rings the soft bell when a soundscape is playing', async () => {
    const controller = makeController();
    const user = await finishEasy(controller);
    await user.click(soundButton());
    await waitFor(() => expect(controller.getState().playing).toBe(true));
    await nextAll(user);
    expect(calls).toContain('chime');
  });

  test('stays silent when the sound is off', async () => {
    const controller = makeController();
    const user = await finishEasy(controller);
    await nextAll(user);
    expect(calls).not.toContain('chime');
    expect(contexts).toBe(0);
  });
});

describe('the prologue has music of its own', () => {
  const mountPrologue = (controller = makeController({ on: false, scene: 'rain', volume: 0.25, hintSeen: true })) => {
    render(
      <MemoryRouter initialEntries={['/prologue']}>
        <App store={createLocalStore(storage)} storage={storage} prologueEnabled ambience={controller} />
      </MemoryRouter>,
    );
    return controller;
  };

  test('the first screen offers the music, and pressing it plays dawn even though the learner picked rain elsewhere', async () => {
    const user = userEvent.setup();
    mountPrologue();
    await screen.findByRole('heading', { level: 1, name: en.prologue.pause.heading });
    const play = screen.getByRole('button', { name: en.prologue.pause.music });
    expect(play).toHaveAttribute('aria-pressed', 'false');
    await user.click(play);
    await waitFor(() => expect(calls).toContain('start:dawn'));
    expect(screen.getByRole('button', { name: en.prologue.pause.music })).toHaveAttribute('aria-pressed', 'true');
    expect(JSON.parse(prefs.getItem(PREFS_KEY)!).scene).toBe('rain'); // their own choice is kept for the practice pages
  });

  test('on the prologue the settings panel has the volume only, and says the music is the prologue’s own', async () => {
    const user = userEvent.setup();
    mountPrologue();
    await screen.findByRole('heading', { level: 1, name: en.prologue.pause.heading });
    await user.click(screen.getByRole('button', { name: en.ambience.options }));
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(screen.getByText(en.ambience.prologueMusic)).toBeVisible();
    expect(screen.getByRole('slider', { name: en.ambience.volume })).toBeVisible();
  });
});
