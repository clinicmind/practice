import { describe, expect, it } from 'vitest';
import { soundBelongsOn, stageFromPath } from './routes';

describe('where sound belongs', () => {
  const PRACTICE = ['/', '/s/foundations', '/s/eft/m/eft-intro', '/s/foundations/m/intake/walkthrough/s1', '/s/foundations/m/intake/drills/easy',
    '/s/foundations/m/intake/reflect', '/progress', '/review', '/m/intake', '/prologue', '/practice', '/practice/log'];
  it.each(['student', 'guest', 'local'] as const)('%s hears it on every practice page', (status) => {
    for (const p of PRACTICE) expect(soundBelongsOn(p, status), `${status} ${p}`).toBe(true);
  });
  it('not on supervisor, sign-in, join, reports or supervision prep pages', () => {
    for (const p of ['/supervisor', '/supervisor/students/x', '/supervisor/reports', '/login', '/join', '/auth/callback', '/reports', '/reports/new', '/supervision-prep']) {
      for (const status of ['student', 'guest', 'local'] as const) expect(soundBelongsOn(p, status), `${status} ${p}`).toBe(false);
    }
  });
  it('not for supervisors, visitors who are not signed in (the public entry page), or people still joining', () => {
    for (const status of ['supervisor', 'signedOut', 'needsCohort', 'loading'] as const) expect(soundBelongsOn('/', status), status).toBe(false);
    expect(soundBelongsOn('/s/foundations', 'supervisor')).toBe(false);
  });
});

describe('stage of a page', () => {
  it('reads the stage from the address; home and old links mean foundations', () => {
    expect(stageFromPath('/s/eft/m/eft-intro')).toBe('eft');
    expect(stageFromPath('/s/dbt')).toBe('dbt');
    expect(stageFromPath('/')).toBe('foundations');
    expect(stageFromPath('/m/intake')).toBe('foundations');
    expect(stageFromPath('/prologue')).toBe('prologue');
  });
});
