import type { TideExtreme, TideSeries } from '../types';
import { levelAt } from './curve';

const MIN = 60_000;
const HOUR = 60 * MIN;

export type Direction = 'rising' | 'falling';

export interface TideState {
  now: number;
  level?: number;
  direction?: Direction;
  /** m per hour, signed. */
  rate?: number;
  prevExtreme?: TideExtreme;
  nextExtreme?: TideExtreme;
  nextLow?: TideExtreme;
  nextHigh?: TideExtreme;
  /** The high water preceding the next low (start of the current/next ebb). */
  highBeforeNextLow?: TideExtreme;
  /** The high water following the next low. */
  highAfterNextLow?: TideExtreme;
  lastLow?: TideExtreme;
  /** Within 45 min after a low water: the tide is turning. */
  turning: boolean;
  /** 0..1 position within the current half-cycle. */
  progress?: number;
}

export function tideState(series: TideSeries, now: number): TideState {
  const ex = series.extremes;
  const nextIdx = ex.findIndex((e) => e.t > now);
  const prevExtreme = nextIdx > 0 ? ex[nextIdx - 1] : nextIdx === -1 ? ex[ex.length - 1] : undefined;
  const nextExtreme = nextIdx >= 0 ? ex[nextIdx] : undefined;
  const nextLowIdx = ex.findIndex((e) => e.t > now && e.type === 'low');
  const nextLow = nextLowIdx >= 0 ? ex[nextLowIdx] : undefined;
  const nextHigh = ex.find((e) => e.t > now && e.type === 'high');
  const highBeforeNextLow = nextLowIdx > 0 ? findBefore(ex, nextLowIdx, 'high') : undefined;
  const highAfterNextLow = nextLowIdx >= 0 ? findAfter(ex, nextLowIdx, 'high') : undefined;
  const lastLow = [...ex].reverse().find((e) => e.t <= now && e.type === 'low');

  const level = levelAt(series.curve, now);
  const ahead = levelAt(series.curve, now + 10 * MIN);
  const behind = levelAt(series.curve, now - 10 * MIN);
  let rate: number | undefined;
  if (ahead !== undefined && behind !== undefined) rate = ((ahead - behind) / (20 * MIN)) * HOUR;
  let direction: Direction | undefined;
  if (nextExtreme) direction = nextExtreme.type === 'high' ? 'rising' : 'falling';
  else if (rate !== undefined) direction = rate >= 0 ? 'rising' : 'falling';

  const turning = !!lastLow && now - lastLow.t < 45 * MIN && now >= lastLow.t;
  const progress = prevExtreme && nextExtreme ? (now - prevExtreme.t) / (nextExtreme.t - prevExtreme.t) : undefined;

  return { now, level, direction, rate, prevExtreme, nextExtreme, nextLow, nextHigh, highBeforeNextLow, highAfterNextLow, lastLow, turning, progress };
}

function findBefore(ex: TideExtreme[], idx: number, type: TideExtreme['type']) {
  for (let i = idx - 1; i >= 0; i--) if (ex[i].type === type) return ex[i];
  return undefined;
}
function findAfter(ex: TideExtreme[], idx: number, type: TideExtreme['type']) {
  for (let i = idx + 1; i < ex.length; i++) if (ex[i].type === type) return ex[i];
  return undefined;
}

export type LowRating = 'Exceptional' | 'Excellent' | 'Good' | 'Moderate' | 'Limited';

export interface LowTideCycle {
  low: TideExtreme;
  prevHigh?: TideExtreme;
  nextHigh?: TideExtreme;
  /** Duration of the ebb (prev high → low). */
  fallingMs?: number;
  /** Duration of the flood (low → next high). */
  risingMs?: number;
  /** Mean of the ebb and flood ranges. */
  range?: number;
  /**
   * How long after low water the level stays within the bottom quarter of the
   * flood range. A practical proxy for "before the water rises significantly".
   */
  lowBandAfterMs?: number;
  /** Same, measured before the low on the falling tide. */
  lowBandBeforeMs?: number;
  /** 0 = lowest low in the forecast period, 1 = highest. */
  percentile: number;
  rating: LowRating;
  /** Range relative to the period's mean range (>1 = spring-like, <1 = neap-like). */
  rangeIndex?: number;
}

export const LOW_BAND_FRACTION = 0.25;

/** The time from a low until the curve crosses low + fraction × range. */
export function timeToRise(series: TideSeries, low: TideExtreme, high: TideExtreme | undefined, fraction = LOW_BAND_FRACTION, dir: 1 | -1 = 1): number | undefined {
  if (!high) return undefined;
  const threshold = low.h + fraction * (high.h - low.h);
  const step = 2 * MIN;
  const limit = Math.abs(high.t - low.t);
  for (let dt = step; dt <= limit; dt += step) {
    const h = levelAt(series.curve, low.t + dir * dt);
    if (h === undefined) return undefined;
    if (h >= threshold) return dt;
  }
  return limit;
}

export function lowTideCycles(series: TideSeries): LowTideCycle[] {
  const ex = series.extremes;
  const lows = ex.map((e, i) => ({ e, i })).filter(({ e }) => e.type === 'low');
  const sorted = lows.map(({ e }) => e.h).sort((a, b) => a - b);
  const pct = (h: number) => {
    if (sorted.length < 2) return 0.5;
    let k = 0;
    while (k < sorted.length && sorted[k] < h) k++;
    return k / (sorted.length - 1);
  };
  const cycles: LowTideCycle[] = lows.map(({ e, i }) => {
    const prevHigh = findBefore(ex, i, 'high');
    const nextHigh = findAfter(ex, i, 'high');
    const ranges = [prevHigh && prevHigh.h - e.h, nextHigh && nextHigh.h - e.h].filter((x): x is number => x !== undefined);
    const range = ranges.length ? ranges.reduce((a, b) => a + b, 0) / ranges.length : undefined;
    const p = pct(e.h);
    return {
      low: e,
      prevHigh,
      nextHigh,
      fallingMs: prevHigh ? e.t - prevHigh.t : undefined,
      risingMs: nextHigh ? nextHigh.t - e.t : undefined,
      range,
      lowBandAfterMs: timeToRise(series, e, nextHigh, LOW_BAND_FRACTION, 1),
      lowBandBeforeMs: timeToRise(series, e, prevHigh, LOW_BAND_FRACTION, -1),
      percentile: p,
      rating: ratingFor(p, sorted.length),
    };
  });
  const ranges = cycles.map((c) => c.range).filter((x): x is number => x !== undefined);
  const meanRange = ranges.reduce((a, b) => a + b, 0) / (ranges.length || 1);
  for (const c of cycles) if (c.range !== undefined && meanRange > 0) c.rangeIndex = c.range / meanRange;
  return cycles;
}

export function ratingFor(percentile: number, n: number): LowRating {
  // With few lows to compare against, avoid claiming anything is exceptional.
  if (percentile <= 0.1 && n >= 20) return 'Exceptional';
  if (percentile <= 0.3) return 'Excellent';
  if (percentile <= 0.55) return 'Good';
  if (percentile <= 0.8) return 'Moderate';
  return 'Limited';
}

export const RATING_ORDER: LowRating[] = ['Exceptional', 'Excellent', 'Good', 'Moderate', 'Limited'];

export function extremesInRange(series: TideSeries, start: number, end: number): TideExtreme[] {
  return series.extremes.filter((e) => e.t >= start && e.t < end);
}
