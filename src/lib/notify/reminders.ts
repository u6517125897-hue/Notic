import type { CoastalLocation, TideSeries } from '../types';
import { lowTideCycles } from '../tide/analysis';
import { dayKey, dayKeyToStart, fmtTime, type TimeFormat, zonedParts, zonedTime, addDays } from '../time';
import { fmtHeight, type Units } from '../format';

export type ReminderKind = 'before-low' | 'low-tomorrow' | 'exceptional-low' | 'on-date';

export interface Reminder {
  id: string;
  locationId: string;
  kind: ReminderKind;
  enabled: boolean;
  /** before-low / on-date: minutes before low water. */
  leadMinutes?: number;
  /** low-tomorrow / exceptional-low: local hour of the evening alert. */
  atHour?: number;
  /** on-date: YYYY-MM-DD in the location's timezone. */
  date?: string;
  /** Skip lows outside daylight. */
  daylightOnly?: boolean;
  createdAt: number;
}

export interface ScheduledNotification {
  id: string;
  reminderId: string;
  fireAt: number;
  title: string;
  body: string;
  eventAt: number;
  locationId: string;
}

export const REMINDER_LABEL: Record<ReminderKind, string> = {
  'before-low': 'Before each low tide',
  'low-tomorrow': 'Low tide tomorrow (evening summary)',
  'exceptional-low': 'Exceptionally low tides',
  'on-date': 'Selected date',
};

export function describeReminder(r: Reminder): string {
  switch (r.kind) {
    case 'before-low':
      return `${r.leadMinutes ?? 120} min before every low tide${r.daylightOnly ? ' in daylight' : ''}`;
    case 'low-tomorrow':
      return `Each evening at ${String(r.atHour ?? 19).padStart(2, '0')}:00 with tomorrow's lows`;
    case 'exceptional-low':
      return `The evening before (${String(r.atHour ?? 19).padStart(2, '0')}:00) each exceptionally low tide`;
    case 'on-date':
      return `${r.date}: ${r.leadMinutes ?? 120} min before low tide`;
  }
}

export function scheduleFor(
  r: Reminder,
  loc: CoastalLocation,
  series: TideSeries,
  now: number,
  fmt: { units: Units; timeFormat: TimeFormat },
  isDaylight?: (t: number) => boolean,
): ScheduledNotification[] {
  if (!r.enabled) return [];
  const tz = loc.timezone;
  const cycles = lowTideCycles(series);
  const out: ScheduledNotification[] = [];
  const h = (x: number) => fmtHeight(x, fmt.units);
  const time = (t: number) => fmtTime(t, tz, fmt.timeFormat);
  const add = (fireAt: number, eventAt: number, title: string, body: string) => {
    if (fireAt > now) out.push({ id: `${r.id}:${fireAt}`, reminderId: r.id, fireAt, eventAt, title, body, locationId: loc.id });
  };

  if (r.kind === 'before-low' || r.kind === 'on-date') {
    const lead = (r.leadMinutes ?? 120) * 60_000;
    for (const c of cycles) {
      if (r.kind === 'on-date' && dayKey(c.low.t, tz) !== r.date) continue;
      if (r.daylightOnly && isDaylight && !isDaylight(c.low.t)) continue;
      const rel = lead >= 3_600_000 ? `${Math.round(lead / 3_600_000 * 10) / 10} h` : `${Math.round(lead / 60_000)} min`;
      add(c.low.t - lead, c.low.t, `${loc.name}: low tide in ${rel}`, `Low tide at ${time(c.low.t)}, ${h(c.low.h)}.${c.nextHigh ? ` Water back up by ${time(c.nextHigh.t)}.` : ''}`);
    }
  }

  if (r.kind === 'low-tomorrow' || r.kind === 'exceptional-low') {
    const hour = r.atHour ?? 19;
    const byDay = new Map<string, typeof cycles>();
    for (const c of cycles) {
      const k = dayKey(c.low.t, tz);
      byDay.set(k, [...(byDay.get(k) ?? []), c]);
    }
    for (const [k, list] of byDay) {
      const dayStart = dayKeyToStart(k, tz);
      const prev = zonedParts(addDays(dayStart, -1, tz), tz);
      const fireAt = zonedTime(prev.year, prev.month, prev.day, hour, 0, tz);
      if (r.kind === 'low-tomorrow') {
        const parts = list.map((c) => `${time(c.low.t)} (${h(c.low.h)})`).join(' and ');
        add(fireAt, list[0].low.t, `${loc.name}: low tide tomorrow`, `Low tide tomorrow at ${parts}.`);
      } else {
        for (const c of list.filter((c) => c.rating === 'Exceptional')) {
          add(fireAt, c.low.t, `${loc.name}: exceptionally low tide tomorrow`, `Tomorrow at ${time(c.low.t)} the tide falls to ${h(c.low.h)}, among the lowest of the coming weeks.`);
        }
      }
    }
  }
  return out.sort((a, b) => a.fireAt - b.fireAt);
}
