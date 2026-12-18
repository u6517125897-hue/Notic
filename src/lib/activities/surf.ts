import type { Conditions, HourlyConditions, TideSeries } from '../types';
import { sunTimes } from '../astro/astro';
import { addDays, dayKey, startOfDay } from '../time';
import { angleBetween, tideAt, windRelation, type TideAt, type WindRelation } from './shore';

const HOUR = 3_600_000;

export type SurfLevel = 'beginner' | 'intermediate' | 'advanced';
export type SurfLabel = 'Very good' | 'Good' | 'Fair' | 'Poor' | 'Flat' | 'Too big' | 'Dark';

/** Wave height (significant, m) and period (s) ranges per ability. */
export const SURF_LEVELS: Record<SurfLevel, { name: string; min: number; ideal: [number, number]; max: number; minPeriod: number; goodPeriod: number }> = {
  beginner: { name: 'Beginner', min: 0.3, ideal: [0.5, 1.0], max: 1.5, minPeriod: 5, goodPeriod: 9 },
  intermediate: { name: 'Intermediate', min: 0.6, ideal: [1.0, 1.9], max: 2.6, minPeriod: 7, goodPeriod: 11 },
  advanced: { name: 'Advanced', min: 1.0, ideal: [1.8, 3.5], max: 5.0, minPeriod: 9, goodPeriod: 13 },
};

export interface SurfHour {
  t: number;
  score: number;
  label: SurfLabel;
  waveHeight: number;
  period?: number;
  windSpeed?: number;
  windGusts?: number;
  windRelation?: WindRelation;
  /** Share of the sea that is local wind chop rather than swell. */
  chop?: number;
  tide?: TideAt;
  notes: string[];
}

export function surfLabel(score: number): SurfLabel {
  if (score >= 7.5) return 'Very good';
  if (score >= 5.5) return 'Good';
  if (score >= 3.5) return 'Fair';
  return 'Poor';
}

/**
 * Score one hour of surf from 0 to 10 for a given ability: wave size (0–4),
 * swell period (0–3) and wind (−3…+3), relative to the direction the beach faces.
 * Returns undefined when there is no wave forecast for the hour.
 */
export function surfHour(h: HourlyConditions, o: { level: SurfLevel; facing?: number; daylight: boolean; tide?: TideAt }): SurfHour | undefined {
  if (h.waveHeight === undefined) return undefined;
  const L = SURF_LEVELS[o.level];
  const hs = h.waveHeight;
  const swellDominant = (h.swellHeight ?? 0) >= 0.4 * hs;
  const period = swellDominant ? h.swellPeriod ?? h.wavePeriod : h.wavePeriod;
  const notes: string[] = [];

  // Swell that arrives from behind the beach (more than ~100° off) is blocked by land.
  const fromDir = swellDominant ? h.swellDirection ?? h.waveDirection : h.waveDirection;
  let exposure = 1;
  if (o.facing !== undefined && fromDir !== undefined) {
    const off = angleBetween(fromDir, o.facing);
    exposure = off <= 45 ? 1 : off <= 100 ? 1 - ((off - 45) / 55) * 0.7 : 0.15;
    if (exposure < 0.7) notes.push('Swell arrives at an angle and loses size');
  }
  const size = hs * exposure;

  let sizeScore: number;
  if (size < L.min) sizeScore = 0;
  else if (size < L.ideal[0]) sizeScore = (4 * (size - L.min)) / (L.ideal[0] - L.min);
  else if (size <= L.ideal[1]) sizeScore = 4;
  else if (size <= L.max) sizeScore = 4 - (2 * (size - L.ideal[1])) / (L.max - L.ideal[1]);
  else sizeScore = 0;

  const periodScore = period === undefined ? 1 : period <= L.minPeriod ? 0 : Math.min(3, (3 * (period - L.minPeriod)) / (L.goodPeriod - L.minPeriod));

  const ws = h.windSpeed;
  const rel = o.facing !== undefined && h.windDirection !== undefined ? windRelation(h.windDirection, o.facing) : undefined;
  let windScore = 0;
  if (ws !== undefined) {
    if (ws < 8) {
      windScore = 2.5;
      notes.push('Light wind: smooth, glassy water');
    } else if (!rel) windScore = ws < 15 ? 1 : ws < 25 ? -0.5 : ws < 35 ? -1.5 : -3;
    else if (rel === 'offshore' || rel === 'cross-offshore') windScore = ws < 25 ? 3 : ws < 40 ? 1 : -1;
    else if (rel === 'cross-shore') windScore = ws < 15 ? 1 : ws < 25 ? 0 : -2;
    else windScore = ws < 12 ? 0.5 : ws < 20 ? -1 : -3;
    if (rel && ws >= 8) notes.push(rel === 'offshore' || rel === 'cross-offshore' ? 'Offshore wind grooms the waves' : rel === 'cross-shore' ? 'Cross-shore wind' : 'Onshore wind makes it choppy');
  }

  const chop = h.windWaveHeight !== undefined && hs > 0 ? Math.min(1, h.windWaveHeight / hs) : undefined;
  const chopPenalty = chop !== undefined && chop > 0.6 && hs > 0.4 ? 1 : 0;
  if (chopPenalty) notes.push('Mostly short wind waves, little clean swell');

  let score = Math.max(0, Math.min(10, sizeScore + periodScore + windScore - chopPenalty + (sizeScore > 0 ? 0.5 : 0)));
  let label: SurfLabel = surfLabel(score);
  if (size < L.min) {
    label = 'Flat';
    score = Math.min(score, 1);
  } else if (size > L.max) {
    label = 'Too big';
    score = Math.min(score, 1);
    notes.unshift(`Bigger than suits a ${L.name.toLowerCase()} surfer`);
  }
  if (!o.daylight) {
    label = 'Dark';
    score = 0;
  }
  return { t: h.t, score: Math.round(score * 10) / 10, label, waveHeight: hs, period, windSpeed: ws, windGusts: h.windGusts, windRelation: rel, chop, tide: o.tide, notes };
}

export interface SurfSession {
  day: string;
  start: number;
  end: number;
  peak: SurfHour;
  mean: number;
  label: SurfLabel;
  hours: SurfHour[];
  /** Set when similar conditions last well beyond the session (6 h or more). */
  similar?: { start: number; end: number };
}

export interface SurfDay {
  day: string;
  start: number;
  best?: SurfSession;
  /** Highest-scoring hour of daylight, even if poor. */
  top?: SurfHour;
  hasWaves: boolean;
}

/** Hourly surf scores for every hour with a wave forecast, with daylight (civil twilight) applied. */
export function surfHours(c: Conditions | undefined, series: TideSeries | undefined, o: { level: SurfLevel; facing?: number; lat: number; lon: number; tz: string; from: number }): SurfHour[] {
  if (!c) return [];
  const sunCache = new Map<string, ReturnType<typeof sunTimes>>();
  const out: SurfHour[] = [];
  for (const h of c.hourly) {
    if (h.t < o.from - HOUR || h.waveHeight === undefined) continue;
    const key = dayKey(h.t, o.tz);
    let sun = sunCache.get(key);
    if (!sun) sunCache.set(key, (sun = sunTimes(startOfDay(h.t, o.tz) + 12 * HOUR, o.lat, o.lon)));
    const daylight = sun.polar ? sun.polar === 'day' : (sun.dawn ?? sun.sunrise ?? 0) <= h.t + HOUR / 2 && h.t + HOUR / 2 <= (sun.dusk ?? sun.sunset ?? 0);
    const r = surfHour(h, { level: o.level, facing: o.facing, daylight, tide: series ? tideAt(series, h.t + HOUR / 2) : undefined });
    if (r) out.push(r);
  }
  return out;
}

/** The best run of surfable hours (Fair or better) on each day. */
export function surfDays(hours: SurfHour[], o: { tz: string; from: number; days: number }): SurfDay[] {
  const out: SurfDay[] = [];
  for (let d = startOfDay(o.from, o.tz), i = 0; i < o.days; d = addDays(d, 1, o.tz), i++) {
    const key = dayKey(d, o.tz);
    const hs = hours.filter((h) => dayKey(h.t, o.tz) === key && h.t + HOUR > o.from);
    const lit = hs.filter((h) => h.label !== 'Dark');
    const top = lit.length ? lit.reduce((a, b) => (b.score > a.score ? b : a)) : undefined;
    // The session is the run of hours around the day's peak that stay within
    // 2 points of it (and at least Fair), so one great hour isn't diluted.
    let best: SurfSession | undefined;
    if (top && top.score >= 3.5) {
      const floor = Math.max(3.5, top.score - 2);
      let i = lit.indexOf(top);
      let j = i;
      const okL = () => i > 0 && lit[i - 1].score >= floor && lit[i].t - lit[i - 1].t === HOUR;
      const okR = () => j < lit.length - 1 && lit[j + 1].score >= floor && lit[j + 1].t - lit[j].t === HOUR;
      // Grow towards the better neighbour, up to a 4-hour session.
      while (j - i < 3 && (okL() || okR())) {
        if (okL() && (!okR() || lit[i - 1].score >= lit[j + 1].score)) i--;
        else j++;
      }
      const run = lit.slice(i, j + 1);
      // How long similar conditions last in all, for an "all day" note.
      let a = i;
      let b = j;
      while (a > 0 && lit[a - 1].score >= floor && lit[a].t - lit[a - 1].t === HOUR) a--;
      while (b < lit.length - 1 && lit[b + 1].score >= floor && lit[b + 1].t - lit[b].t === HOUR) b++;
      const mean = run.reduce((a, h) => a + h.score, 0) / run.length;
      best = { day: key, start: run[0].t, end: run[run.length - 1].t + HOUR, peak: top, mean, label: surfLabel(mean), hours: run, similar: b - a >= 5 ? { start: lit[a].t, end: lit[b].t + HOUR } : undefined };
    }
    out.push({ day: key, start: d, best, top, hasWaves: hs.length > 0 });
  }
  return out;
}
