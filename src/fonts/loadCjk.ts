let started = false;

/**
 * The Traditional Chinese fonts are split into hundreds of small @font-face rules (about 540 kB of CSS).
 * A student reading in English does not need them, so they load only when Chinese text is on screen:
 * the Chinese interface, or another language's example response. Safe to call many times.
 */
export function loadCjkFonts(): void {
  if (started) return;
  started = true;
  import('./cjk').catch(() => { started = false; /* the system's Chinese font is used instead */ });
}
