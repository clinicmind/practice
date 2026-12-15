import { useEffect, useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';

/**
 * A short cross-fade (at most 200 ms, see styles.css) when the learner follows a link inside the app.
 *
 * The browser has to take its "before" picture and then be handed the page change inside its callback, so a normal
 * link click cannot be left to run by itself. This takes over plain left-clicks on links within the app and navigates
 * from inside document.startViewTransition(). Everything else is left alone: browsers without the API, a learner who
 * asks for reduced motion, modified clicks (new tab), links that leave the site, links to the page you are on,
 * back and forward, and any link marked data-no-vt (a Link that passes `state` or `replace` must carry it,
 * because this hand-off does not pass those on).
 */
export function ViewTransitions() {
  const navigate = useNavigate();
  const { key } = useLocation();
  const finish = useRef<(() => void) | null>(null);
  // The new page is on screen: tell the browser it can take the "after" picture.
  useLayoutEffect(() => { finish.current?.(); finish.current = null; }, [key]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const start = (document as Document & { startViewTransition?: (cb: () => Promise<void> | void) => unknown }).startViewTransition;
      if (typeof start !== 'function') return;
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download') || a.hasAttribute('data-no-vt')) return;
      let url: URL;
      try { url = new URL(a.href, window.location.href); } catch { return; }
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return; // same page, or a jump within it
      e.preventDefault();
      const to = url.pathname + url.search + url.hash;
      (document as Document & { startViewTransition: (cb: () => Promise<void> | void) => unknown }).startViewTransition(
        () => new Promise<void>((resolve) => {
          finish.current = resolve;
          flushSync(() => navigate(to));
          window.setTimeout(resolve, 300); // never leave the page frozen if the navigation did not change anything
        }),
      );
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [navigate]);
  return null;
}
