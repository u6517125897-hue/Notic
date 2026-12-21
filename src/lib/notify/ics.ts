import type { ScheduledNotification } from './reminders';
import { isNative, shareTextFile } from '../native';

const stamp = (t: number) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

/** Calendar file: one event per tidal event with an alarm at the reminder time. */
export function buildIcs(items: ScheduledNotification[], calendarName: string): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Luxury Marine//Tide Planner//EN', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(calendarName)}`];
  const now = stamp(Date.now());
  for (const n of items) {
    const leadMin = Math.max(0, Math.round((n.eventAt - n.fireAt) / 60_000));
    lines.push(
      'BEGIN:VEVENT',
      `UID:${n.id.replace(/[^A-Za-z0-9:-]/g, '')}@luxury-marine`,
      `DTSTAMP:${now}`,
      `DTSTART:${stamp(n.eventAt)}`,
      `DTEND:${stamp(n.eventAt + 30 * 60_000)}`,
      `SUMMARY:${esc(n.title)}`,
      `DESCRIPTION:${esc(n.body + '\nPredicted astronomical tide. Check local conditions before going out.')}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc(n.title)}`,
      `TRIGGER:-PT${leadMin}M`,
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadFile(name: string, content: string, type = 'text/calendar') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Hand a calendar file to the user: a download in the browser, the share sheet
 * in the native apps (where downloads go nowhere useful).
 */
export async function exportCalendar(name: string, content: string, title = 'Add to calendar') {
  if (isNative()) return shareTextFile(name, content, title);
  downloadFile(name, content);
  return true;
}
