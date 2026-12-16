// Timezone-aware helpers. All instants are epoch milliseconds (UTC); every
// user-facing time is rendered in the selected location's IANA timezone.

const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

const partsCache = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(tz: string): Intl.DateTimeFormat {
  let f = partsCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    partsCache.set(tz, f);
  }
  return f;
}

export interface ZonedParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export function zonedParts(t: number, tz: string): ZonedParts {
  const p: Record<string, number> = {};
  for (const part of partsFormatter(tz).formatToParts(new Date(t))) {
    if (part.type !== 'literal') p[part.type] = Number(part.value);
  }
  return { year: p.year, month: p.month, day: p.day, hour: p.hour % 24, minute: p.minute, second: p.second };
}

/** Offset of `tz` from UTC at instant t, in ms (e.g. +3_600_000 for CET). */
export function tzOffset(t: number, tz: string): number {
  const z = zonedParts(t, tz);
  const asUtc = Date.UTC(z.year, z.month - 1, z.day, z.hour, z.minute, z.second);
  return asUtc - Math.floor(t / 1000) * 1000;
}

/** Epoch ms for a wall-clock time in tz (handles DST by iterating once). */
export function zonedTime(year: number, month: number, day: number, hour = 0, minute = 0, tz: string): number {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  let t = guess - tzOffset(guess, tz);
  t = guess - tzOffset(t, tz);
  return t;
}

export function startOfDay(t: number, tz: string): number {
  const z = zonedParts(t, tz);
  return zonedTime(z.year, z.month, z.day, 0, 0, tz);
}

export function addDays(t: number, n: number, tz: string): number {
  const z = zonedParts(t, tz);
  const d = new Date(Date.UTC(z.year, z.month - 1, z.day + n));
  return zonedTime(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), z.hour, z.minute, tz);
}

/** YYYY-MM-DD in tz. */
export function dayKey(t: number, tz: string): string {
  const z = zonedParts(t, tz);
  return `${z.year}-${String(z.month).padStart(2, '0')}-${String(z.day).padStart(2, '0')}`;
}

export function dayKeyToStart(key: string, tz: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return zonedTime(y, m, d, 0, 0, tz);
}

export type TimeFormat = '24h' | '12h';

export function fmtTime(t: number, tz: string, format: TimeFormat = '24h'): string {
  return new Intl.DateTimeFormat(format === '24h' ? 'en-GB' : 'en-US', {
    timeZone: tz,
    hour: format === '24h' ? '2-digit' : 'numeric',
    minute: '2-digit',
    hour12: format === '12h',
  }).format(new Date(t));
}

export function fmtDay(t: number, tz: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: tz, ...opts }).format(new Date(t));
}

export function fmtTzName(t: number, tz: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, timeZoneName: 'short' }).formatToParts(new Date(t));
  return parts.find((p) => p.type === 'timeZoneName')?.value ?? tz;
}

/** "2h 35m", "45m", "3d 4h". Always positive. */
export function fmtDuration(ms: number): string {
  const m = Math.max(0, Math.round(Math.abs(ms) / MIN));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const mm = m % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${String(mm).padStart(2, '0')}m`;
  return `${mm}m`;
}

/** Relative phrase: "in 2h 35m" / "2h 35m ago". */
export function fmtRelative(t: number, now: number): string {
  const d = t - now;
  if (Math.abs(d) < MIN) return 'now';
  return d > 0 ? `in ${fmtDuration(d)}` : `${fmtDuration(d)} ago`;
}

export function isSameDay(a: number, b: number, tz: string): boolean {
  return dayKey(a, tz) === dayKey(b, tz);
}
