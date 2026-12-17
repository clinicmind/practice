/**
 * The "calm" modules: clinical ethics (suicide risk among them) and the therapist's virtues. They get no growth points,
 * no confetti and no sound; finishing one shows a quiet card instead (docs/design/2026-12-17-growth.md).
 */
export const isCalmModule = (slug: string): boolean => slug === 'ethics' || slug.startsWith('ethics-') || slug === 'virtues' || slug.startsWith('virtues-');

/** Item ids are `<module slug>-<e|m|h><number>` (content build rule), so the module is the id without its last part. */
export const slugOfItem = (itemId: string): string => itemId.replace(/-[emh]\d+$/, '');

/** Not offered as a "check-in": rehearsing a suicide-risk conversation out of the blue can be activating. */
export const NOT_FOR_CHECK_IN = new Set(['ethics-risk']);
