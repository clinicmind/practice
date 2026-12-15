/** How long after leaving a writing field the sound stays low. Stops it pumping up and down when moving between fields. */
export const DUCK_RELEASE_MS = 2000;

const NON_TEXT_INPUTS = new Set(['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'file', 'image', 'color', 'hidden']);

/** Fields where the learner writes. Not the volume slider, checkboxes or buttons. */
export function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof Element)) return false;
  if (el.tagName === 'TEXTAREA') return true;
  if (el.tagName === 'INPUT') return !NON_TEXT_INPUTS.has((el as HTMLInputElement).type);
  return el.closest('[contenteditable=""], [contenteditable="true"]') !== null;
}

/**
 * Tells `onChange` true when the learner starts writing (focus enters a writing field) and false two seconds after
 * focus has left every writing field. Returns a function that stops listening.
 */
export function trackTyping(doc: Document, onChange: (typing: boolean) => void): () => void {
  let typing = false;
  let release: ReturnType<typeof setTimeout> | undefined;
  const set = (v: boolean) => { if (v !== typing) { typing = v; onChange(v); } };
  const enter = () => { if (release) { clearTimeout(release); release = undefined; } set(true); };
  const onFocusIn = (e: Event) => { if (isTypingTarget(e.target)) enter(); };
  const onFocusOut = (e: Event) => {
    if (!isTypingTarget(e.target) || !typing) return;
    if (release) clearTimeout(release);
    release = setTimeout(() => { release = undefined; set(false); }, DUCK_RELEASE_MS);
  };
  // Typing itself keeps it low, e.g. when a field was focused before this started listening.
  const onInput = (e: Event) => { if (isTypingTarget(e.target)) enter(); };
  doc.addEventListener('focusin', onFocusIn);
  doc.addEventListener('focusout', onFocusOut);
  doc.addEventListener('input', onInput);
  if (isTypingTarget(doc.activeElement)) enter();
  return () => {
    doc.removeEventListener('focusin', onFocusIn);
    doc.removeEventListener('focusout', onFocusOut);
    doc.removeEventListener('input', onInput);
    if (release) clearTimeout(release);
  };
}
