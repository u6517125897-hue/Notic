import type { Conditions, HourlyConditions, TideSeries } from '../types';
import { moonIllumination, sunTimes } from '../astro/astro';
import { solunarDay, type SolunarDay } from '../astro/solunar';
import { conditionsAt } from '../providers/openmeteo-conditions';
import { addDays, dayKey, startOfDay } from '../time';
import { tideAt } from './shore';

const HOUR = 3_600_000;

export type FishLabel = 'Excellent' | 'Good' | 'Fair' | 'Poor';

export interface FishHour {
  t: number;
  score: number;
  label: FishLabel;
  /** Why the hour scores well. */
  reasons: string[];
  /** What counts against it. */
  warnings: string[];
}

export interface FishWindow {
  start: number;
  end: number;
  peak: FishHour;
  label: FishLabel;
  reasons: string[];
  warnings: string[];
}

export interface FishDay {
  day: string;
  start: number;
  solunar: SolunarDay;
  moon: string;
  windows: FishWindow[];
  hours: FishHour[];
  /** Weather was available for this day. */
  weather: boolean;
}

export function fishLabel(score: number): FishLabel {
  if (score >= 7) return 'Excellent';
  if (score >= 5) return 'Good';
  if (score >= 3) return 'Fair';
  return 'Poor';
}

function pressureTrend(c: Conditions | undefined, t: number): number | undefined {
  const now = conditionsAt(c, t)?.pressure;
  const before = conditionsAt(c, t - 3 * HOUR)?.pressure;
  return now !== undefined && before !== undefined ? now - before : undefined;
}

/**
 * Score one hour for fishing from 0 to 10 with the traditional angler's rules:
 * solunar periods, dawn and dusk, moving water, the moon near new or full,
 * and a slowly falling barometer, minus rough weather.
 */
export function fishHour(
  t: number,
  o: { series?: TideSeries; c?: Conditions; sol: SolunarDay; sunrise?: number; sunset?: number; moonBonus: number },
): FishHour {
  const mid = t + HOUR / 2;
  const reasons: string[] = [];
  const warnings: string[] = [];
  let score = 1;

  for (const p of o.sol.periods) {
    if (mid < p.start || mid > p.end) continue;
    const half = (p.end - p.start) / 2;
    const closeness = 1 - Math.min(1, Math.abs(mid - p.peak) / half);
    score += p.kind === 'major' ? 2 + closeness : 1 + closeness * 0.5;
    reasons.push(p.kind === 'major' ? 'Major solunar period' : 'Minor solunar period');
  }

  for (const [ev, name] of [[o.sunrise, 'Dawn'], [o.sunset, 'Dusk']] as const) {
    if (ev === undefined) continue;
    const d = Math.abs(mid - ev);
    if (d <= HOUR) {
      score += 2;
      reasons.push(name);
    } else if (d <= 2 * HOUR) score += 1;
  }

  const tide = o.series ? tideAt(o.series, mid) : undefined;
  if (tide) {
    score += 2 * tide.flow;
    if (tide.flow > 0.6) reasons.push('Tide running');
    if (tide.rising && tide.stage < 0.6) {
      score += 0.5;
      reasons.push('Early flood tide');
    }
    if (tide.flow < 0.25) warnings.push('Slack water');
  }

  score += o.moonBonus;

  const h: HourlyConditions | undefined = conditionsAt(o.c, t);
  const trend = pressureTrend(o.c, t);
  if (trend !== undefined) {
    if (trend <= -0.5 && trend >= -3) {
      score += 0.5;
      reasons.push('Pressure easing');
    } else if (trend < -3) {
      score -= 0.5;
      warnings.push('Pressure falling fast');
    }
  }
  if (h) {
    if ((h.windGusts ?? 0) >= 50) {
      score -= 3;
      warnings.push('Strong gusts');
    } else if ((h.windGusts ?? 0) >= 38) {
      score -= 1;
      warnings.push('Gusty');
    }
    if ((h.waveHeight ?? 0) >= 2.5) {
      score -= 2;
      warnings.push('Big waves');
    }
    if ((h.weatherCode ?? 0) >= 95) {
      score -= 4;
      warnings.push('Thunderstorms');
    }
    if ((h.precipitation ?? 0) >= 4) {
      score -= 1;
      warnings.push('Heavy rain');
    }
  }
  score = Math.max(0, Math.min(10, score));
  return { t, score: Math.round(score * 10) / 10, label: fishLabel(score), reasons: [...new Set(reasons)], warnings: [...new Set(warnings)] };
}

/** Fishing scores for each hour of each day, and the best one or two windows per day. */
export function fishingDays(series: TideSeries | undefined, c: Conditions | undefined, o: { lat: number; lon: number; tz: string; from: number; days: number }): FishDay[] {
  const out: FishDay[] = [];
  for (let d = startOfDay(o.from, o.tz), i = 0; i < o.days; d = addDays(d, 1, o.tz), i++) {
    const next = addDays(d, 1, o.tz);
    if (series && d > series.end) break;
    const sol = solunarDay(d, o.lat, o.lon);
    const sun = sunTimes(d + 12 * HOUR, o.lat, o.lon);
    const { phase } = moonIllumination(d + 12 * HOUR);
    const toSyzygy = Math.min(phase, Math.abs(phase - 0.5), 1 - phase);
    const moonBonus = toSyzygy < 0.05 ? 1 : toSyzygy < 0.1 ? 0.5 : 0;
    const moon = phase < 0.05 || phase > 0.95 ? 'New moon' : Math.abs(phase - 0.5) < 0.05 ? 'Full moon' : '';
    const hours: FishHour[] = [];
    for (let t = d; t < next; t += HOUR) {
      const f = fishHour(t, { series, c, sol, sunrise: sun.sunrise, sunset: sun.sunset, moonBonus });
      if (moon && f.score >= 3) f.reasons.push(moon);
      hours.push(f);
    }
    out.push({
      day: dayKey(d, o.tz),
      start: d,
      solunar: sol,
      moon,
      hours,
      windows: bestWindows(hours.filter((h) => h.t + HOUR > o.from)),
      weather: !!c && c.weatherEnd >= d && !c.weatherError,
    });
  }
  return out;
}

/** Up to two non-overlapping windows: runs of hours within 1.5 points of the day's best. */
function bestWindows(hours: FishHour[]): FishWindow[] {
  const out: FishWindow[] = [];
  const used = new Set<number>();
  for (let k = 0; k < 2; k++) {
    const free = hours.filter((h) => !used.has(h.t));
    if (!free.length) break;
    const peak = free.reduce((a, b) => (b.score > a.score ? b : a));
    if (peak.score < 3 || (out.length && peak.score < out[0].peak.score - 2)) break;
    let i = hours.indexOf(peak);
    let j = i;
    const ok = (h?: FishHour) => h && !used.has(h.t) && h.score >= Math.max(3, peak.score - 1.5);
    while (j - i < 3 && ok(hours[i - 1])) i--;
    while (j - i < 3 && ok(hours[j + 1])) j++;
    const run = hours.slice(i, j + 1);
    // Keep windows apart so the second is a genuinely different time of day.
    for (const h of hours) if (h.t >= run[0].t - 2 * HOUR && h.t <= run[run.length - 1].t + 2 * HOUR) used.add(h.t);
    out.push({
      start: run[0].t,
      end: run[run.length - 1].t + HOUR,
      peak,
      label: peak.label,
      reasons: [...new Set(run.flatMap((h) => h.reasons))],
      warnings: [...new Set(run.flatMap((h) => h.warnings))].filter((w) => w !== 'Slack water' || run.every((h) => h.warnings.includes('Slack water'))),
    });
  }
  return out.sort((a, b) => a.start - b.start);
}
