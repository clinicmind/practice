/**
 * A reflection that is typed but not saved yet. It is kept for this tab (sessionStorage, like a practice answer's draft),
 * so leaving the page does not lose it and the supervision prep sheet can say "you have one waiting".
 * Nothing here is sent anywhere.
 */
const PREFIX = 'cm.reflect-draft.';
const key = (moduleSlug: string, promptId: string) => `${PREFIX}${moduleSlug}.${promptId}`;

export function loadReflectionDraft(moduleSlug: string, promptId: string): string {
  try { return sessionStorage.getItem(key(moduleSlug, promptId)) ?? ''; } catch { return ''; }
}

/** An empty or blank text removes the draft. */
export function saveReflectionDraft(moduleSlug: string, promptId: string, text: string): void {
  try {
    if (text.trim().length === 0) sessionStorage.removeItem(key(moduleSlug, promptId));
    else sessionStorage.setItem(key(moduleSlug, promptId), text);
  } catch { /* best effort */ }
}

export function clearReflectionDraft(moduleSlug: string, promptId: string): void {
  try { sessionStorage.removeItem(key(moduleSlug, promptId)); } catch { /* best effort */ }
}

/** How many reflections are typed but not saved. */
export function unsavedReflectionCount(): number {
  try {
    let n = 0;
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k?.startsWith(PREFIX) && (sessionStorage.getItem(k) ?? '').trim().length > 0) n++;
    }
    return n;
  } catch { return 0; }
}
