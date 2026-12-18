import type { Conditions, HourlyConditions, TideSeries } from '../types';
import { lowTideCycles, type LowTideCycle } from '../tide/analysis';
import { sunTimes } from '../astro/astro';
import { conditionsBetween } from '../providers/openmeteo-conditions';
import { addDays, dayKey, startOfDay } from '../time';
import { coastalWindows, type CoastalWindow } from './windows';

const HOUR = 3_600_000;

export type DayVerdict = 'Great' | 'Good' | 'Fair' | 'Poor';

/** Why part of a day's forecast is missing. */
export type Missing = 'loading' | 'unavailable' | 'not-yet' | 'no-model';

export interface OutlookDay {
  key: string;
  start: number;
  /** Every low water on this calendar day, including ones already past. */
  lows: LowTideCycle[];
  /** The best outing for the chosen stay, among this day's lows still ahead. */
  best?: CoastalWindow;
  /** The tide prediction does not reach this day. */
  beyondTides: boolean;
  sunrise?: number;
  sunset?: number;
  polar?: 'day' | 'night';
  weather: {
    missing?: Missing;
    tempMin?: number;
    tempMax?: number;
    /** Strongest wind and gust in daylight (all day in polar night). */
    windMax?: number;
    gustMax?: number;
    windDirection?: number;
    rainSum?: number;
    rainChance?: number;
    weatherCode?: number;
  };
  marine: {
    missing?: Missing;
    waveMax?: number;
    swellPeriod?: number;
  };
  /** What the verdict is based on. */
  basis: 'full' | 'no-waves' | 'tide-only';
  score?: number;
  verdict?: DayVerdict;
  /** One of the three best days in the outlook. */
  top: boolean;
}

export interface OutlookOptions {
  lat: number;
  lon: number;
  tz: string;
  now: number;
  days: number;
  durationHours: number;
  /** Set while conditions are loading or failed to load. */
  conditionsMissing?: 'loading' | 'unavailable';
}

export function verdictFor(score: number): DayVerdict {
  if (score >= 68) return 'Great';
  if (score >= 52) return 'Good';
  if (score >= 36) return 'Fair';
  return 'Poor';
}

/** Most frequent weather code, but any thunderstorm wins. */
function dominantCode(hours: HourlyConditions[]): number | undefined {
  const codes = hours.map((h) => h.weatherCode).filter((c): c is number => c !== undefined);
  if (!codes.length) return undefined;
  const storm = codes.filter((c) => c >= 95);
  if (storm.length) return Math.max(...storm);
  const count = new Map<number, number>();
  for (const c of codes) count.set(c, (count.get(c) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
}

const nums = (hours: HourlyConditions[], f: (h: HourlyConditions) => number | undefined) =>
  hours.map(f).filter((x): x is number => x !== undefined);
const maxOf = (a: number[]) => (a.length ? Math.max(...a) : undefined);
const minOf = (a: number[]) => (a.length ? Math.min(...a) : undefined);

/**
 * A day-by-day outlook: the best low-tide outing of each day with that day's
 * weather, wind and waves. Days the forecasts do not reach are marked as such
 * rather than filled in.
 */
export function dailyOutlook(series: TideSeries, conditions: Conditions | undefined, o: OutlookOptions): OutlookDay[] {
  const first = startOfDay(o.now, o.tz);
  const last = addDays(first, o.days, o.tz);
  const cycles = lowTideCycles(series).filter((c) => c.low.t >= first && c.low.t < last);
  // Outings still possible: the stay must end after now.
  const windows = coastalWindows(series, conditions, {
    durationHours: o.durationHours, lat: o.lat, lon: o.lon, tz: o.tz, from: first, until: last,
  }).filter((w) => w.leave > o.now);

  const out: OutlookDay[] = [];
  for (let d = first, i = 0; i < o.days; d = addDays(d, 1, o.tz), i++) {
    const key = dayKey(d, o.tz);
    const next = addDays(d, 1, o.tz);
    const lows = cycles.filter((c) => dayKey(c.low.t, o.tz) === key);
    const dayWindows = windows.filter((w) => dayKey(w.cycle.low.t, o.tz) === key);
    const best = dayWindows.length ? dayWindows.reduce((a, b) => (b.score > a.score ? b : a)) : undefined;
    const sun = sunTimes(d + 12 * HOUR, o.lat, o.lon);

    const all = conditionsBetween(conditions, d, next - 1);
    const lit = sun.polar === 'night' ? all : sun.sunrise !== undefined && sun.sunset !== undefined ? all.filter((h) => h.t >= sun.sunrise! - HOUR && h.t <= sun.sunset!) : all;
    const wx = lit.filter((h) => h.windSpeed !== undefined);
    const sea = lit.filter((h) => h.waveHeight !== undefined);
    const windiest = wx.reduce<HourlyConditions | undefined>((a, b) => (!a || (b.windSpeed ?? 0) > (a.windSpeed ?? 0) ? b : a), undefined);

    const weatherMissing: Missing | undefined = o.conditionsMissing
      ?? (conditions?.weatherError ? 'unavailable' : wx.length ? undefined : 'not-yet');
    const marineMissing: Missing | undefined = o.conditionsMissing
      ?? (sea.length ? undefined : conditions && !conditions.marineAvailable ? 'no-model' : 'not-yet');

    const temps = nums(all, (h) => h.temperature);
    const rain = nums(all, (h) => h.precipitation);
    const day: OutlookDay = {
      key,
      start: d,
      lows,
      best,
      beyondTides: d > series.end,
      sunrise: sun.sunrise,
      sunset: sun.sunset,
      polar: sun.polar,
      weather: weatherMissing
        ? { missing: weatherMissing }
        : {
            tempMin: minOf(temps),
            tempMax: maxOf(temps),
            windMax: windiest?.windSpeed,
            windDirection: windiest?.windDirection,
            gustMax: maxOf(nums(wx, (h) => h.windGusts)),
            rainSum: rain.length ? rain.reduce((a, b) => a + b, 0) : undefined,
            rainChance: maxOf(nums(lit, (h) => h.precipitationProbability)),
            weatherCode: dominantCode(lit),
          },
      marine: marineMissing
        ? { missing: marineMissing }
        : { waveMax: maxOf(nums(sea, (h) => h.waveHeight)), swellPeriod: maxOf(nums(sea, (h) => h.swellPeriod)) },
      basis: weatherMissing ? 'tide-only' : marineMissing && marineMissing !== 'no-model' ? 'no-waves' : 'full',
      top: false,
    };
    if (best) {
      // The window score adds a bonus when conditions are known; drop it so
      // days with and without a weather forecast compare on the same scale.
      day.score = Math.max(0, best.score - (best.conditions.available ? 10 : 0));
      day.verdict = verdictFor(day.score);
    }
    out.push(day);
  }

  const ranked = out.filter((d) => d.score !== undefined && d.verdict !== 'Poor' && d.verdict !== 'Fair').sort((a, b) => b.score! - a.score!);
  for (const d of ranked.slice(0, 3)) d.top = true;
  return out;
}
