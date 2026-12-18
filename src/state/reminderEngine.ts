import { useEffect, useState } from 'react';
import { useStore } from './store';
import { loadTides } from '../lib/providers/registry';
import { scheduleFor, type ScheduledNotification } from '../lib/notify/reminders';
import { syncQueue } from '../lib/notify/scheduler';
import { sunTimes } from '../lib/astro/astro';
import { startOfDay } from '../lib/time';

/** Recomputes the notification queue from cached tide forecasts. */
export function useReminderEngine(): ScheduledNotification[] {
  const reminders = useStore((s) => s.reminders);
  const locations = useStore((s) => s.locations);
  const settings = useStore((s) => s.settings);
  const [queue, setQueue] = useState<ScheduledNotification[]>([]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 3 * 3_600_000);
    // Coming back to the app (or tab) after a while: refresh with the latest forecast.
    const onShow = () => document.visibilityState === 'visible' && setTick((t) => t + 1);
    document.addEventListener('visibilitychange', onShow);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, []);
  useEffect(() => {
    let alive = true;
    (async () => {
      const out: ScheduledNotification[] = [];
      const now = Date.now();
      for (const r of reminders.filter((x) => x.enabled)) {
        const loc = locations.find((l) => l.id === r.locationId);
        if (!loc) continue;
        try {
          const series = await loadTides(loc, settings.keys);
          const daylight = (t: number) => {
            const s = sunTimes(startOfDay(t, loc.timezone) + 12 * 3_600_000, loc.lat, loc.lon);
            if (s.polar) return s.polar === 'day';
            return s.sunrise !== undefined && s.sunset !== undefined && t >= s.sunrise && t <= s.sunset;
          };
          out.push(...scheduleFor(r, loc, series, now, settings, daylight));
        } catch {
          /* location temporarily unavailable */
        }
      }
      out.sort((a, b) => a.fireAt - b.fireAt);
      if (!alive) return;
      setQueue(out);
      await syncQueue(out);
    })();
    return () => {
      alive = false;
    };
  }, [reminders, locations, settings, tick]);
  return queue;
}
