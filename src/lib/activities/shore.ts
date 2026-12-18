import type { Conditions, TideSeries } from '../types';
import { levelAt } from '../tide/curve';

const MIN = 60_000;

/** Smallest angle between two compass directions, 0–180°. */
export function angleBetween(a: number, b: number): number {
  return Math.abs(((((a - b) % 360) + 540) % 360) - 180);
}

/** Weighted mean of compass directions (degrees), or undefined if they cancel out. */
export function circularMean(degs: number[], weights?: number[]): number | undefined {
  let x = 0;
  let y = 0;
  degs.forEach((d, i) => {
    const w = weights?.[i] ?? 1;
    x += Math.cos((d * Math.PI) / 180) * w;
    y += Math.sin((d * Math.PI) / 180) * w;
  });
  if (Math.hypot(x, y) < 1e-6 * degs.length) return undefined;
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/**
 * Which way the beach faces, estimated from where the waves arrive from: waves
 * reach a beach from the open sea, so their mean direction points out to sea.
 */
export function estimateFacing(c: Conditions | undefined): number | undefined {
  if (!c) return undefined;
  const dirs: number[] = [];
  const w: number[] = [];
  for (const h of c.hourly) {
    if (h.waveDirection === undefined || h.waveHeight === undefined) continue;
    dirs.push(h.waveDirection);
    w.push(h.waveHeight);
  }
  return dirs.length >= 24 ? circularMean(dirs, w) : undefined;
}

export type WindRelation = 'offshore' | 'cross-offshore' | 'cross-shore' | 'cross-onshore' | 'onshore';

/** How the wind blows relative to a beach facing `facing` (wind direction is where it comes from). */
export function windRelation(windFrom: number, facing: number): WindRelation {
  const d = angleBetween(windFrom, facing);
  if (d <= 30) return 'onshore';
  if (d <= 67.5) return 'cross-onshore';
  if (d <= 112.5) return 'cross-shore';
  if (d <= 150) return 'cross-offshore';
  return 'offshore';
}

export const relationLabel: Record<WindRelation, string> = {
  offshore: 'Offshore',
  'cross-offshore': 'Cross-offshore',
  'cross-shore': 'Cross-shore',
  'cross-onshore': 'Cross-onshore',
  onshore: 'Onshore',
};

export interface TideAt {
  /** 0 = at the low, 1 = at the high, interpolated within the current half-cycle. */
  stage: number;
  rising: boolean;
  /** m/h, signed. */
  rate: number;
  /** |rate| as a fraction of the fastest rate in this half-cycle. */
  flow: number;
  label: string;
}

/** Where the tide stands at time t: low, mid or high, rising or falling, and how fast it runs. */
export function tideAt(series: TideSeries, t: number): TideAt | undefined {
  const ex = series.extremes;
  const i = ex.findIndex((e) => e.t > t);
  if (i <= 0) return undefined;
  const prev = ex[i - 1];
  const next = ex[i];
  const h = levelAt(series.curve, t);
  const a = levelAt(series.curve, t - 10 * MIN);
  const b = levelAt(series.curve, t + 10 * MIN);
  if (h === undefined || a === undefined || b === undefined) return undefined;
  const lo = Math.min(prev.h, next.h);
  const hi = Math.max(prev.h, next.h);
  const stage = hi > lo ? Math.max(0, Math.min(1, (h - lo) / (hi - lo))) : 0.5;
  const rising = next.type === 'high';
  const rate = ((b - a) / 20) * 60;
  // A cosine-shaped half-cycle runs fastest at mid-tide: π/2 × range / duration.
  const peakRate = ((Math.PI / 2) * (hi - lo)) / ((next.t - prev.t) / 3_600_000);
  const flow = peakRate > 0 ? Math.min(1, Math.abs(rate) / peakRate) : 0;
  const where = stage < 0.25 ? 'Low' : stage > 0.75 ? 'High' : 'Mid';
  return { stage, rising, rate, flow, label: `${where} tide, ${rising ? 'rising' : 'falling'}` };
}
