import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { LocaleProvider } from '../i18n';
import { en } from '../i18n/en';
import { zhHant } from '../i18n/zh-Hant';
import { PwaBanner } from './PwaBanner';
import { pwaStatus } from './pwaStatus';

beforeEach(() => { pwaStatus.reset(); localStorage.clear(); });

const show = () => render(<LocaleProvider><PwaBanner /></LocaleProvider>);

describe('PwaBanner', () => {
  test('shows nothing until the service worker reports something', () => {
    show();
    expect(screen.queryByRole('status')).toBeNull();
  });

  test('a new version waits for the student: "Reload to update" applies it, "Later" hides the prompt', async () => {
    const apply = vi.fn();
    const user = userEvent.setup();
    show();
    act(() => pwaStatus.needRefresh(apply));
    expect(screen.getByRole('status')).toHaveTextContent(en.guest.updateText);
    expect(apply).not.toHaveBeenCalled(); // never reloads by itself: a student may be in the middle of an answer
    await user.click(screen.getByRole('button', { name: en.guest.updateReload }));
    expect(apply).toHaveBeenCalledTimes(1);
    act(() => pwaStatus.needRefresh(apply));
    await user.click(screen.getByRole('button', { name: en.guest.updateLater }));
    expect(screen.queryByRole('status')).toBeNull();
  });

  test('says once that offline use is ready, and can be dismissed', async () => {
    const user = userEvent.setup();
    show();
    act(() => pwaStatus.offlineReady());
    expect(screen.getByRole('status')).toHaveTextContent(en.guest.offlineReady);
    await user.click(screen.getByRole('button', { name: en.guest.dismiss }));
    expect(screen.queryByRole('status')).toBeNull();
  });

  test('Traditional Chinese text', () => {
    localStorage.setItem('cm.practice.locale', 'zh-Hant');
    show();
    act(() => pwaStatus.needRefresh(() => {}));
    expect(screen.getByRole('status')).toHaveTextContent(zhHant.guest.updateText);
  });
});
