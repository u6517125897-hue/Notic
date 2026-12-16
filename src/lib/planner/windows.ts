import type { Conditions, HourlyConditions, TideSeries } from '../types';
import { levelAt } from '../tide/curve';
import { lowTideCycles, type LowTideCycle } from '../tide/analysis';
import { sunTimes } from '../astro/astro';
import { conditionsBetween } from '../providers/openmeteo-conditions';
import { startOfDay } from '../time';

const MIN = 60_000;
const HOUR = 60 * MIN;

export interface Hazard {
  severity: 'caution' | 'warning';
  text: string;
}

export interface WindowConditions {
  available: boolean;
  marineAvailable: boolean;
  /** Why waves are missing: the wave model has no cell here, or does not reach this date yet. */
  marineMissing?: 'no-model' | 'not-yet';
  windMax?: number;
  gustMax?: number;
  windDirection?: number;
  waveMax?: number;
  swellMax?: number;
  swellPeriod?: number;
  precipitation?: number;
  precipitationProbability?: number;
  temperature?: number;
  cloudCover?: number;
  weatherCode?: number;
}

export interface CoastalWindow {
  cycle: LowTideCycle;
  arrive: number;
  leave: number;
  durationMs: number;
  levelAtArrive: number;
  levelAtLeave: number;
  maxLevel: number;
  /** Max level above the low as a fraction of the tidal range (0 = stays at the low). */
  riseFraction: number;
  /** Time after the low until the water leaves the bottom quarter of the range. */
  lowBandEnds?: number;
  /** Time spent before leaving with the water still in the low band. */
  daylightFraction: number;
  sunrise?: number;
  sunset?: number;
  conditions: WindowConditions;
  hazards: Hazard[];
  fit: 'Water stays low' | 'Rising by the end' | 'Too long for this tide';
  score: number;
}

/** Choose the arrival time that keeps the water as low as possible for the whole stay. */
export function bestWindowForLow(series: TideSeries, cycle: LowTideCycle, durationMs: number) {
  const { low } = cycle;
  let best = { arrive: low.t - durationMs / 2, max: Infinity };
  for (let s = low.t - durationMs; s <= low.t; s += 5 * MIN) {
    let max = -Infinity;
    for (let t = s; t <= s + durationMs; t += 5 * MIN) {
      const h = levelAt(series.curve, t);
      if (h === undefined) {
        max = Infinity;
        break;
      }
      if (h > max) max = h;
    }
    if (max < best.max - 1e-6) best = { arrive: s, max };
  }
  return best;
}

function summarise(hours: HourlyConditions[], marineAvailable: boolean, marineEnd = 0, start = 0): WindowConditions {
  const pick = (f: (h: HourlyConditions) => number | undefined) => hours.map(f).filter((x): x is number => x !== undefined);
  const max = (a: number[]) => (a.length ? Math.max(...a) : undefined);
  const sum = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) : undefined);
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : undefined);
  const wind = pick((h) => h.windSpeed);
  const waves = pick((h) => h.waveHeight);
  const mid = hours[Math.floor(hours.length / 2)];
  return {
    available: wind.length > 0,
    marineAvailable: marineAvailable && waves.length > 0,
    marineMissing: waves.length > 0 ? undefined : !marineAvailable ? 'no-model' : start > marineEnd ? 'not-yet' : 'no-model',
    windMax: max(wind),
    gustMax: max(pick((h) => h.windGusts)),
    windDirection: mid?.windDirection,
    waveMax: max(waves),
    swellMax: max(pick((h) => h.swellHeight)),
    swellPeriod: max(pick((h) => h.swellPeriod)),
    precipitation: sum(pick((h) => h.precipitation)),
    precipitationProbability: max(pick((h) => h.precipitationProbability)),
    temperature: avg(pick((h) => h.temperature)),
    cloudCover: avg(pick((h) => h.cloudCover)),
    weatherCode: mid?.weatherCode,
  };
}

export function hazardsFor(c: WindowConditions, w: { daylightFraction: number; riseFraction: number }): Hazard[] {
  const out: Hazard[] = [];
  if (w.daylightFraction < 0.5) out.push({ severity: 'warning', text: 'Mostly after dark' });
  else if (w.daylightFraction < 1) out.push({ severity: 'caution', text: 'Partly in darkness' });
  if (w.riseFraction > 0.4) out.push({ severity: 'warning', text: 'Water climbs well up the beach before you leave' });
  if (!c.available) return out;
  if ((c.gustMax ?? 0) >= 60) out.push({ severity: 'warning', text: `Gusts to ${Math.round(c.gustMax!)} km/h` });
  else if ((c.gustMax ?? 0) >= 40) out.push({ severity: 'caution', text: `Gusts to ${Math.round(c.gustMax!)} km/h` });
  if (c.marineAvailable) {
    if ((c.waveMax ?? 0) >= 2.5) out.push({ severity: 'warning', text: `Rough sea, waves to ${c.waveMax!.toFixed(1)} m` });
    else if ((c.waveMax ?? 0) >= 1.5) out.push({ severity: 'caution', text: `Waves to ${c.waveMax!.toFixed(1)} m` });
    if ((c.swellPeriod ?? 0) >= 12 && (c.swellMax ?? 0) >= 1) {
      out.push({ severity: 'caution', text: `Long-period swell (${Math.round(c.swellPeriod!)} s): waves surge far up the beach` });
    }
  }
  if ((c.precipitation ?? 0) >= 2) out.push({ severity: 'caution', text: `Rain, ${c.precipitation!.toFixed(1)} mm` });
  if (c.weatherCode !== undefined && c.weatherCode >= 95) out.push({ severity: 'warning', text: 'Thunderstorms forecast' });
  if (c.weatherCode === 45 || c.weatherCode === 48) out.push({ severity: 'caution', text: 'Fog: the returning tide is hard to see' });
  return out;
}

function daylightOverlap(a: number, b: number, sunrise?: number, sunset?: number): number {
  if (sunrise === undefined || sunset === undefined) return 1;
  const s = Math.max(a, sunrise);
  const e = Math.min(b, sunset);
  return Math.max(0, e - s) / (b - a);
}

export function coastalWindows(
  series: TideSeries,
  conditions: Conditions | undefined,
  opts: { durationHours: number; lat: number; lon: number; tz: string; from: number; until: number },
): CoastalWindow[] {
  const durationMs = opts.durationHours * HOUR;
  const cycles = lowTideCycles(series).filter((c) => c.low.t >= opts.from && c.low.t <= opts.until);
  return cycles
    .map((cycle) => {
      const { arrive, max } = bestWindowForLow(series, cycle, durationMs);
      const leave = arrive + durationMs;
      const range = cycle.range ?? 0;
      const riseFraction = range > 0 && Number.isFinite(max) ? (max - cycle.low.h) / range : 0;
      const sun = sunTimes(startOfDay(cycle.low.t, opts.tz) + 12 * HOUR, opts.lat, opts.lon);
      const daylightFraction = sun.polar === 'night' ? 0 : sun.polar === 'day' ? 1 : daylightOverlap(arrive, leave, sun.sunrise, sun.sunset);
      const conds = summarise(conditionsBetween(conditions, arrive, leave), !!conditions?.marineAvailable, conditions?.marineEnd, arrive);
      const fit: CoastalWindow['fit'] = riseFraction <= 0.2 ? 'Water stays low' : riseFraction <= 0.4 ? 'Rising by the end' : 'Too long for this tide';
      const hazards = hazardsFor(conds, { daylightFraction, riseFraction });
      // Score: lower lows, tighter fit and daylight rank higher; hazards rank lower.
      let score = (1 - cycle.percentile) * 40 + (1 - Math.min(1, riseFraction / 0.5)) * 25 + daylightFraction * 25;
      score -= hazards.filter((h) => h.severity === 'warning').length * 15 + hazards.filter((h) => h.severity === 'caution').length * 5;
      if (conds.available) score += 10;
      return {
        cycle,
        arrive,
        leave,
        durationMs,
        levelAtArrive: levelAt(series.curve, arrive) ?? NaN,
        levelAtLeave: levelAt(series.curve, leave) ?? NaN,
        maxLevel: max,
        riseFraction,
        lowBandEnds: cycle.lowBandAfterMs !== undefined ? cycle.low.t + cycle.lowBandAfterMs : undefined,
        daylightFraction,
        sunrise: sun.sunrise,
        sunset: sun.sunset,
        conditions: conds,
        hazards,
        fit,
        score: Math.round(Math.max(0, Math.min(100, score))),
      };
    })
    .filter((w) => Number.isFinite(w.maxLevel));
}
