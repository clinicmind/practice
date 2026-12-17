import { addDays } from './time';

/**
 * A weekly reminder as a calendar file the student adds to their own calendar (plan 3.9). Made in the browser:
 * no server, no notification permission, nothing sent anywhere. Times are "floating" local times, so the reminder
 * stays at the hour the student picked wherever their phone is.
 */
export const WEEKDAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const;

/** weekday: 0 = Monday … 6 = Sunday. The first such day and time that is not in the past. */
export function nextOccurrence(weekday: number, time: string, now: Date): Date {
  const [h, m] = time.split(':').map(Number);
  const today = (now.getDay() + 6) % 7;
  let d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ((weekday - today + 7) % 7), h, m);
  if (d.getTime() <= now.getTime()) d = addDays(d, 7);
  return d;
}

const pad = (n: number) => String(n).padStart(2, '0');
const local = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
const utc = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
const escape = (t: string) => t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** RFC 5545 line folding: at most 75 octets a line, never inside a character. */
function fold(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '';
  let size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // continuation lines start with a space
    if (size + n > limit) { out.push(cur); cur = ''; size = 0; }
    cur += ch;
    size += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

export function weeklyIcs(o: { weekday: number; time: string; title: string; description: string; url?: string; now: Date; uid: string }): string {
  const start = nextOccurrence(o.weekday, o.time, o.now);
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ClinicMind Practice//Weekly practice//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${o.uid}`,
    `DTSTAMP:${utc(o.now)}`,
    `DTSTART:${local(start)}`,
    'DURATION:PT30M',
    `RRULE:FREQ=WEEKLY;BYDAY=${WEEKDAYS[o.weekday]}`,
    `SUMMARY:${escape(o.title)}`,
    `DESCRIPTION:${escape(o.description)}`,
    ...(o.url ? [`URL:${o.url}`] : []),
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escape(o.title)}`, 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}
