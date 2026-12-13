import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { App } from './App';
import { GUEST_KEY } from './auth/guest';
import { en } from './i18n/en';
import { createLocalStore } from './progress/localStore';
import { Mem, PathSpy, buildFixture, serve, spy } from './test/appHarness';
import { createFakeBackend } from './test/fakeSupabase';

// Usability fixes from the first real-browser trial. All text and answers are fictional.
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

const LONG = 'I would reflect the worry and then ask what it is like to carry it.';
const mountApp = (url: string, opts: { guest?: boolean } = {}) => {
  if (opts.guest) storage.setItem(GUEST_KEY, 'on');
  return render(
    <MemoryRouter initialEntries={[url]}>
      <App store={createLocalStore(storage)} storage={storage} extrasEnabled backend={opts.guest ? createFakeBackend().backend : undefined} />
      <PathSpy />
    </MemoryRouter>,
  );
};
async function seedAttempts(ids: string[], criteriaMet = [true, true, false]) {
  const store = createLocalStore(storage);
  for (const id of ids) await store.saveAttempt({ itemId: id, response: LONG, criteriaMet });
}

describe('self-study does not lock the course order', () => {
  test('a self-study learner opens any module directly, with no walkthrough done', async () => {
    mountApp('/s/foundations/m/alliance', { guest: true });
    expect(await screen.findByRole('heading', { level: 1, name: 'Alliance (fixture)' })).toBeInTheDocument();
    expect(spy.path).toBe('/s/foundations/m/alliance');
  });

  test('a self-study learner opens the hard level directly', async () => {
    mountApp('/s/foundations/m/intake/drills/hard', { guest: true });
    expect(await screen.findByRole('heading', { level: 1, name: en.drillsPage.heading(en.levels.hard) })).toBeInTheDocument();
    expect(spy.path).toBe('/s/foundations/m/intake/drills/hard');
  });

  test('the module page lists every level as open, and the course list has no locked module', async () => {
    mountApp('/s/foundations/m/intake', { guest: true });
    await screen.findByRole('heading', { level: 1, name: 'Intake (fixture)' });
    expect(screen.queryByText(en.module.levelLocked)).toBeNull();
    expect(screen.getByRole('link', { name: new RegExp(en.levels.hard) })).toBeInTheDocument();
  });

  test('the home list shows no module as locked', async () => {
    mountApp('/', { guest: true });
    await screen.findByRole('link', { name: 'Alliance (fixture)' });
    expect(screen.queryByText(en.stage.locked)).toBeNull();
  });

  test('class mode is unchanged: a module whose earlier walkthrough is not done is still locked', async () => {
    mountApp('/s/foundations/m/alliance');
    expect((await screen.findAllByText(en.stage.lockedNeedsWalkthrough('Intake (fixture)'))).length).toBeGreaterThan(0);
    expect(spy.path).not.toBe('/s/foundations/m/alliance');
  });

  test('class mode is unchanged: the hard level stays locked until the earlier level is passed', async () => {
    mountApp('/s/foundations/m/intake/drills/hard');
    expect((await screen.findAllByText(en.module.levelLockedReason(en.levels.medium))).length).toBeGreaterThan(0);
    expect(spy.path).toBe('/s/foundations/m/intake');
  });
});

describe('practice navigation', () => {
  test('after a reload the level opens on the first question not yet answered, not on the first', async () => {
    await seedAttempts(['intake-e01', 'intake-e02', 'intake-e03']);
    mountApp('/s/foundations/m/intake/drills/easy');
    expect(await screen.findByText(en.drill.questionOf(4, 10))).toBeInTheDocument();
  });

  test('a question that was answered but did not meet the bar counts as answered for resuming', async () => {
    await seedAttempts(['intake-e01'], [false, false, false]);
    mountApp('/s/foundations/m/intake/drills/easy');
    expect(await screen.findByText(en.drill.questionOf(2, 10))).toBeInTheDocument();
  });

  test('with nothing answered it opens on the first question', async () => {
    mountApp('/s/foundations/m/intake/drills/easy');
    expect(await screen.findByText(en.drill.questionOf(1, 10))).toBeInTheDocument();
  });

  test('going back to a finished question shows a Next question button, and it moves on', async () => {
    const user = userEvent.setup();
    await seedAttempts(['intake-e01', 'intake-e02', 'intake-e03']);
    mountApp('/s/foundations/m/intake/drills/easy');
    await screen.findByText(en.drill.questionOf(4, 10));
    expect(screen.queryByRole('button', { name: en.drill.next })).toBeNull(); // a fresh question has no Next
    await user.click(screen.getByRole('button', { name: en.drill.previous }));
    expect(await screen.findByText(en.drill.questionOf(3, 10))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: en.drill.next }));
    expect(await screen.findByText(en.drill.questionOf(4, 10))).toBeInTheDocument();
  });

  test('Next and Previous take the learner back to the top of the page', async () => {
    const user = userEvent.setup();
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    await seedAttempts(['intake-e01', 'intake-e02', 'intake-e03']);
    mountApp('/s/foundations/m/intake/drills/easy');
    await screen.findByText(en.drill.questionOf(4, 10));
    expect(scroll).not.toHaveBeenCalled(); // opening on the right question does not move the page
    await user.click(screen.getByRole('button', { name: en.drill.previous }));
    await screen.findByText(en.drill.questionOf(3, 10));
    expect(scroll).toHaveBeenLastCalledWith({ top: 0, left: 0 });
    await user.click(screen.getByRole('button', { name: en.drill.next }));
    await screen.findByText(en.drill.questionOf(4, 10));
    expect(scroll).toHaveBeenCalledTimes(2);
    expect(document.activeElement).toHaveTextContent(en.drill.questionOf(4, 10));
    scroll.mockRestore();
  });

  test('the first question has no Previous button', async () => {
    mountApp('/s/foundations/m/intake/drills/easy');
    await screen.findByText(en.drill.questionOf(1, 10));
    expect(screen.queryByRole('button', { name: en.drill.previous })).toBeNull();
  });
});

describe('the second reflection place', () => {
  test('the module reflection page says in one sentence how it relates to the supervision prep sheet', async () => {
    mountApp('/s/foundations/m/intake/reflect');
    expect(await screen.findByText(en.reflect.prepRelation)).toBeInTheDocument();
  });

  test('an unsaved reflection is kept, and the prep sheet says it is waiting instead of "not written yet"', async () => {
    const user = userEvent.setup();
    const first = mountApp('/s/foundations/m/intake/reflect');
    await user.type((await screen.findAllByRole('textbox'))[0], 'Half written thought');
    first.unmount();
    mountApp('/supervision-prep');
    expect(await screen.findByRole('heading', { level: 1, name: en.practiceExtras.prep.heading })).toBeInTheDocument();
    expect(screen.getByText(en.practiceExtras.prep.unsavedReflection)).toBeInTheDocument();
    expect(screen.queryByText(en.practiceExtras.prep.noReflections)).toBeNull();
    expect(screen.getByText(en.practiceExtras.prep.relation)).toBeInTheDocument();
  });

  test('the typed reflection is back in the box when the learner returns, and saving clears the "waiting" note', async () => {
    const user = userEvent.setup();
    const first = mountApp('/s/foundations/m/intake/reflect');
    await user.type((await screen.findAllByRole('textbox'))[0], 'Half written thought');
    first.unmount();
    const second = mountApp('/s/foundations/m/intake/reflect');
    const box = (await screen.findAllByRole('textbox'))[0];
    expect(box).toHaveValue('Half written thought');
    await user.click(screen.getAllByRole('button', { name: en.reflect.save })[0]);
    await screen.findByText(en.reflect.saved);
    second.unmount();
    mountApp('/supervision-prep');
    await screen.findByRole('heading', { level: 1, name: en.practiceExtras.prep.heading });
    expect(screen.queryByText(en.practiceExtras.prep.unsavedReflection)).toBeNull();
    expect(within(screen.getByRole('main')).getAllByText(/Half written thought/).length).toBeGreaterThan(0);
  });

  test('with no reflection at all the prep sheet still says none has been written', async () => {
    mountApp('/supervision-prep');
    expect(await screen.findByText(en.practiceExtras.prep.noReflections)).toBeInTheDocument();
    expect(screen.queryByText(en.practiceExtras.prep.unsavedReflection)).toBeNull();
  });
});

describe('the progress page when there is little to show', () => {
  test('with no answers it says what to do first, without "not enough data"', async () => {
    mountApp('/progress');
    expect(await screen.findByRole('heading', { level: 1, name: en.evidence.student.heading })).toBeInTheDocument();
    expect(screen.getByText(en.evidence.student.noAttempts)).toBeInTheDocument();
    expect(screen.getByText(en.evidence.student.starter.retention(0))).toBeInTheDocument();
    expect(screen.getByText(en.evidence.student.starter.discrimination(0))).toBeInTheDocument();
    expect(screen.getByText(en.evidence.student.starter.curves)).toBeInTheDocument();
    expect(screen.queryByText(en.evidence.notEnough(0))).toBeNull();
  });
});

describe('the offline banner', () => {
  test('is not shown again after the learner closed it once', async () => {
    const { pwaStatus } = await import('./pwa/pwaStatus');
    pwaStatus.reset();
    pwaStatus.offlineReady();
    expect(pwaStatus.get().kind).toBe('offlineReady');
    pwaStatus.dismiss();
    pwaStatus.offlineReady(); // the next visit tells us again
    expect(pwaStatus.get().kind).toBe('none');
    pwaStatus.reset();
  });
});

describe('the practice criteria heading', () => {
  test('"What to aim for" is on the page, not only a hidden label', async () => {
    mountApp('/s/foundations/m/intake/drills/easy');
    const h = await screen.findByRole('heading', { name: en.practiceExtras.scaffold.heading });
    expect(h).toBeVisible();
    await waitFor(() => expect(screen.getAllByRole('listitem').some((li) => /criterion one/.test(li.textContent ?? ''))).toBe(true));
  });
});
