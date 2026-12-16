import type { TideExtreme, TidePoint } from '../types';

const MIN = 60_000;

export function sampleCurve(fn: (t: number) => number, start: number, end: number, stepMin = 10): TidePoint[] {
  const out: TidePoint[] = [];
  const step = stepMin * MIN;
  for (let t = Math.floor(start / step) * step; t <= end; t += step) out.push({ t, h: fn(t) });
  return out;
}

/** Locate highs and lows of a continuous function, refined to ~30 s. */
export function findExtremes(fn: (t: number) => number, start: number, end: number, stepMin = 6): TideExtreme[] {
  const step = stepMin * MIN;
  const out: TideExtreme[] = [];
  let tPrev = start - step;
  let hPrev = fn(tPrev);
  let hCur = fn(start);
  for (let t = start; t <= end; t += step) {
    const hNext = fn(t + step);
    const isLow = hCur < hPrev && hCur <= hNext;
    const isHigh = hCur > hPrev && hCur >= hNext;
    if (isLow || isHigh) {
      // Golden-section refinement in [t - step, t + step].
      let a = t - step;
      let b = t + step;
      const sign = isLow ? 1 : -1;
      const g = (Math.sqrt(5) - 1) / 2;
      let c = b - g * (b - a);
      let d = a + g * (b - a);
      while (b - a > 30_000) {
        if (sign * fn(c) < sign * fn(d)) b = d;
        else a = c;
        c = b - g * (b - a);
        d = a + g * (b - a);
      }
      const te = Math.round((a + b) / 2 / 60_000) * 60_000;
      out.push({ t: te, h: fn(te), type: isLow ? 'low' : 'high' });
    }
    tPrev = t;
    hPrev = hCur;
    hCur = hNext;
  }
  void tPrev;
  return dedupeExtremes(out);
}

/** Merge tiny wiggles: consecutive same-type extremes keep the more extreme one. */
export function dedupeExtremes(ex: TideExtreme[]): TideExtreme[] {
  const out: TideExtreme[] = [];
  for (const e of ex) {
    const last = out[out.length - 1];
    if (last && last.type === e.type) {
      if ((e.type === 'low' && e.h < last.h) || (e.type === 'high' && e.h > last.h)) out[out.length - 1] = e;
      continue;
    }
    // Discard pairs separated by < 1.5 h and < 3 cm: these are numerical ripples, not tides.
    if (last && e.t - last.t < 90 * MIN && Math.abs(e.h - last.h) < 0.03) {
      out.pop();
      continue;
    }
    out.push(e);
  }
  return out;
}

/**
 * Standard cosine interpolation between successive high and low waters.
 * NOAA recommends this for subordinate stations, which only publish extremes.
 */
export function cosineCurve(extremes: TideExtreme[], stepMin = 10): TidePoint[] {
  const out: TidePoint[] = [];
  const step = stepMin * MIN;
  for (let i = 0; i < extremes.length - 1; i++) {
    const a = extremes[i];
    const b = extremes[i + 1];
    const first = Math.ceil(a.t / step) * step;
    for (let t = first; t < b.t; t += step) {
      const f = (t - a.t) / (b.t - a.t);
      out.push({ t, h: a.h + ((b.h - a.h) * (1 - Math.cos(Math.PI * f))) / 2 });
    }
  }
  const last = extremes[extremes.length - 1];
  if (last) out.push({ t: last.t, h: last.h });
  return out;
}

/** Linear interpolation on a sorted point array. Returns undefined outside coverage. */
export function levelAt(points: TidePoint[], t: number): number | undefined {
  if (!points.length || t < points[0].t || t > points[points.length - 1].t) return undefined;
  let lo = 0;
  let hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (points[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = points[lo];
  const b = points[hi];
  if (b.t === a.t) return a.h;
  return a.h + ((b.h - a.h) * (t - a.t)) / (b.t - a.t);
}

export function shiftSeriesTimes<T extends TidePoint>(points: T[], offsetMs: number): T[] {
  if (!offsetMs) return points;
  return points.map((p) => ({ ...p, t: p.t + offsetMs }));
}
