/** Date-only helpers working on ISO "YYYY-MM-DD" strings (UTC, no time zone drift). */

const DAY_MS = 24 * 60 * 60 * 1000;

export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Today's local date as "YYYY-MM-DD". */
export function todayIso(now: Date = new Date()): string {
  return toIsoDate(now);
}

export function isIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function toUtcMs(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
}

export function addDays(iso: string, days: number): string {
  const d = new Date(toUtcMs(iso) + days * DAY_MS);
  return d.toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (positive if `to` is later). */
export function diffDays(from: string, to: string): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

const WEEKDAYS = ['vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'];

/** "12.15." style short date, optionally with the weekday. */
export function formatShortDate(iso: string, withWeekday = false): string {
  const [, m, d] = iso.split('-');
  const base = `${m}.${d}.`;
  if (!withWeekday) return base;
  const weekday = WEEKDAYS[new Date(toUtcMs(iso)).getUTCDay()];
  return `${base} ${weekday}`;
}
