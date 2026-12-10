/** One decimal, with a sign for changes. */
export const one = (n: number): string => (Math.round(n * 10) / 10).toFixed(1);
export const signed = (n: number): string => { const v = Math.round(n * 10) / 10; return `${v > 0 ? '+' : ''}${v.toFixed(1)}`; };
export const pct = (rate: number): string => `${Math.round(rate * 100)}%`;
/** "reflection-of-feeling" to "reflection of feeling". Skill names are content codes, not translated. */
export const skillName = (code: string): string => code.replace(/-/g, ' ');
