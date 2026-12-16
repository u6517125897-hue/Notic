import { moonIllumination, moonTimes, moonTransits, sunTimes } from './astro';

const HOUR = 3_600_000;

export interface SolunarPeriod {
  start: number;
  end: number;
  peak: number;
  kind: 'major' | 'minor';
  cause: 'Moon overhead' | 'Moon underfoot' | 'Moonrise' | 'Moonset';
}

export interface SolunarDay {
  periods: SolunarPeriod[];
  /** 0–4 activity index (traditional solunar theory, not a biological forecast). */
  rating: number;
  ratingLabel: string;
  phaseName?: string;
}

/**
 * Solunar periods after John Alden Knight's theory: major periods are ±1 h around
 * lunar transits, minor periods are ±30 min around moonrise and moonset. The day
 * index rises near new and full moon and when a period overlaps sunrise or sunset.
 */
export function solunarDay(dayStart: number, lat: number, lon: number): SolunarDay {
  const dayEnd = dayStart + 24 * HOUR;
  const periods: SolunarPeriod[] = [];
  for (const tr of moonTransits(dayStart, dayEnd, lat, lon)) {
    periods.push({ start: tr.t - HOUR, end: tr.t + HOUR, peak: tr.t, kind: 'major', cause: tr.type === 'upper' ? 'Moon overhead' : 'Moon underfoot' });
  }
  const mt = moonTimes(dayStart, lat, lon);
  if (mt.rise !== undefined) periods.push({ start: mt.rise - HOUR / 2, end: mt.rise + HOUR / 2, peak: mt.rise, kind: 'minor', cause: 'Moonrise' });
  if (mt.set !== undefined) periods.push({ start: mt.set - HOUR / 2, end: mt.set + HOUR / 2, peak: mt.set, kind: 'minor', cause: 'Moonset' });
  periods.sort((a, b) => a.peak - b.peak);

  const { phase } = moonIllumination(dayStart + 12 * HOUR);
  const distToSyzygy = Math.min(phase, Math.abs(phase - 0.5), 1 - phase); // 0 at new/full
  let score = distToSyzygy < 0.04 ? 2 : distToSyzygy < 0.09 ? 1.4 : distToSyzygy < 0.15 ? 0.8 : 0.4;
  const sun = sunTimes(dayStart + 12 * HOUR, lat, lon);
  const sunEvents = [sun.sunrise, sun.sunset].filter((x): x is number => x !== undefined);
  for (const p of periods) {
    if (sunEvents.some((s) => s >= p.start - HOUR && s <= p.end + HOUR)) score += p.kind === 'major' ? 0.8 : 0.5;
  }
  const rating = Math.max(0, Math.min(4, Math.round(score)));
  const labels = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'];
  return { periods, rating, ratingLabel: labels[rating] };
}
