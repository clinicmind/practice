/** Calendar helpers in the student's own local time: a "day" and a "week" are what their calendar shows. */

const pad = (n: number) => String(n).padStart(2, '0');

/** YYYY-MM-DD in local time. */
export const dayKey = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Local midnight of a YYYY-MM-DD key. */
export const fromDayKey = (k: string): Date => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (d: Date, n: number): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());

/** Local midnight of the Monday that starts the week holding `d`. */
export function weekStart(d: Date): Date {
  const offset = (d.getDay() + 6) % 7; // Monday 0 … Sunday 6
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset);
}

/** The local day of an ISO timestamp, or undefined for one that cannot be read. */
export function dayOf(iso: string): string | undefined {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? undefined : dayKey(new Date(t));
}
