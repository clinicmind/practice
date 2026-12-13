import '@testing-library/jest-dom/vitest';

// Unsaved drill drafts live in sessionStorage; never let them leak between tests.
import { afterEach } from 'vitest';
afterEach(() => { try { sessionStorage.clear(); } catch { /* not available */ } });

// jsdom has no layout, so window.scrollTo only logs "Not implemented". Drills call it on Next/Previous.
if (typeof window !== 'undefined') window.scrollTo = (() => {}) as typeof window.scrollTo;
