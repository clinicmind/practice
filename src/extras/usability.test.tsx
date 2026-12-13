import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { DrillCard } from '../components/DrillCard';
import type { Drill } from '../content/schema';
import { LocaleProvider } from '../i18n';
import { en } from '../i18n/en';
import { zhHant } from '../i18n/zh-Hant';
import { zhHans } from '../i18n/zh-Hans';
import { ExtrasProvider } from './ExtrasContext';
import { ReviseOnce } from './ReviseOnce';
import { CriteriaPeek } from './Scaffold';

// All text is fictional.
const CRITERIA: [string, string, string] = ['Asks an open question', 'Stays brief', 'Invites the client'];
const mk = (level: Drill['level']): Drill => ({
  id: `intake-${level[0]}01`, level, skill: 'open-question', context: 'First session.',
  client: "I'm not sure where to start.", criteria: CRITERIA,
});

describe('"Revise once more"', () => {
  const setup = (locale: 'en' | 'zh-Hant' | 'zh-Hans' = 'en') => {
    render(<LocaleProvider initial={locale}><ReviseOnce criteria={CRITERIA} firstVersion="First try" /></LocaleProvider>);
    return userEvent.setup();
  };

  test.each([['en', en], ['zh-Hant', zhHant], ['zh-Hans', zhHans]] as const)('%s: says next to the box that it is practice, not saved, no effect on passing', (loc, str) => {
    setup(loc);
    const x = str.practiceExtras.revise;
    const box = screen.getByRole('textbox', { name: x.textLabel });
    const note = screen.getByText(x.practiceNote);
    expect(note).toBeVisible();
    expect(box.getAttribute('aria-describedby')).toContain(note.id);
  });

  test('offers "none of these / something else" besides the three criteria, and it can be used', async () => {
    const user = setup();
    const x = en.practiceExtras.revise;
    const group = screen.getByRole('group', { name: x.focusLegend });
    expect(within(group).getAllByRole('radio')).toHaveLength(4);
    await user.click(within(group).getByRole('radio', { name: x.focusOther }));
    await user.type(screen.getByRole('textbox', { name: x.textLabel }), 'A second version');
    await user.click(screen.getByRole('button', { name: x.show }));
    expect(screen.getByText(x.focusLabelOther)).toBeInTheDocument();
    expect(screen.getByText('A second version')).toBeInTheDocument();
    expect(screen.getByText(x.practiceNote)).toBeInTheDocument(); // the reminder stays on the comparison too
  });

  test('a criterion still works as before', async () => {
    const user = setup();
    const x = en.practiceExtras.revise;
    await user.click(screen.getByRole('radio', { name: CRITERIA[1] }));
    await user.type(screen.getByRole('textbox', { name: x.textLabel }), 'Shorter');
    await user.click(screen.getByRole('button', { name: x.show }));
    expect(screen.getByText(x.focusLabel(CRITERIA[1]))).toBeInTheDocument();
  });
});

describe('"What to aim for" heading', () => {
  test.each([['en', en], ['zh-Hant', zhHant], ['zh-Hans', zhHans]] as const)('%s: the heading text is on the page, above the list', (loc, str) => {
    render(<LocaleProvider initial={loc}><CriteriaPeek criteria={CRITERIA} fold={false} /></LocaleProvider>);
    const h = screen.getByRole('heading', { name: str.practiceExtras.scaffold.heading });
    expect(h).toBeVisible();
    expect(h.textContent!.trim().length).toBeGreaterThan(0);
    expect(screen.getByRole('list', { name: str.practiceExtras.scaffold.heading })).toBeInTheDocument();
  });

  test('a folded list keeps its heading visible and the button opens the list', async () => {
    const user = userEvent.setup();
    render(<LocaleProvider initial="en"><CriteriaPeek criteria={CRITERIA} fold /></LocaleProvider>);
    expect(screen.getByRole('heading', { name: en.practiceExtras.scaffold.heading })).toBeVisible();
    expect(screen.queryByRole('list')).toBeNull();
    await user.click(screen.getByRole('button', { name: en.practiceExtras.scaffold.show }));
    expect(screen.getByRole('list')).toBeVisible();
  });
});

describe('Next question on a finished question', () => {
  const attempt = { id: 'a1', itemId: 'intake-e01', response: 'Earlier text that is long enough', criteriaMet: [true, true, false], createdAt: '2026-01-01T00:00:00.000Z' };
  const show = (attempts: typeof attempt[], onNext?: () => void) => render(
    <LocaleProvider initial="en"><ExtrasProvider enabled>
      <DrillCard drill={mk('easy')} attempts={attempts} onSubmit={async () => {}} getModel={async () => ({ model_response: 'm', why: 'w', avoid: 'a' })} onNext={onNext} />
    </ExtrasProvider></LocaleProvider>,
  );

  test('a question with an earlier attempt shows a Next question button while writing', async () => {
    const user = userEvent.setup();
    const next = vi.fn();
    show([attempt], next);
    await user.click(screen.getByRole('button', { name: en.drill.next }));
    expect(next).toHaveBeenCalledTimes(1);
  });

  test('a question never answered has none (the Submit button is the way forward)', () => {
    show([], vi.fn());
    expect(screen.queryByRole('button', { name: en.drill.next })).toBeNull();
  });
});
