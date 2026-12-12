import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { isPublicPath } from './publicPaths';

/**
 * Sets the page title and description while a page is shown, and puts back what was there before when it goes.
 * (The static index.html carries a bilingual default, which is what link previews and search results read.)
 */
export function usePageMeta(title: string | undefined, description?: string): void {
  useEffect(() => {
    if (title === undefined) return;
    const before = document.title;
    document.title = title;
    let tag = document.head.querySelector<HTMLMetaElement>('meta[name="description"]');
    const created = tag === null;
    const beforeDescription = tag?.getAttribute('content') ?? null;
    if (description !== undefined) {
      if (!tag) {
        tag = document.createElement('meta');
        tag.name = 'description';
        document.head.appendChild(tag);
      }
      tag.setAttribute('content', description);
    }
    return () => {
      document.title = before;
      if (description === undefined || !tag) return;
      if (created) tag.remove();
      else if (beforeDescription !== null) tag.setAttribute('content', beforeDescription);
    };
  }, [title, description]);
}

/** Asks search engines not to list any page that is not public (see isPublicPath). Renders nothing. */
export function RouteRobots(): null {
  const { pathname } = useLocation();
  useEffect(() => {
    let tag = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (isPublicPath(pathname)) { tag?.remove(); return; }
    if (!tag) {
      tag = document.createElement('meta');
      tag.name = 'robots';
      document.head.appendChild(tag);
    }
    tag.setAttribute('content', 'noindex');
  }, [pathname]);
  return null;
}
