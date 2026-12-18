import { describe, expect, it } from 'vitest';
import { dailyOutlook, verdictFor } from './outlook';
import { findExtremes, sampleCurve } from '../tide/curve';
import { CONSTITUENTS } from '../tide/harmonic';
import type { Conditions, HourlyConditions, TideSeries } from '../types';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const T0 = Date.UTC(2026, 11, 16, 6);
const M2 = (CONSTITUENTS.M2 * Math.PI) / 180;
const S2 = (CONSTITUENTS.S2 * Math.PI) / 180;
const f = (t: number) => {
  const h = (t - T0) / HOUR;
  return 3 + 2 * Math.cos(M2 * h - 1) + 0.6 * Math.cos(S2 * h - 2);
};

function series(days = 35): TideSeries {
  const start = T0 - 2 * DAY;
  const end = T0 + days * DAY;
  return {
    provider: 'openmeteo', providerName: 'test', kind: 'harmonic-model', datum: 'test', datumShort: 'T',
    curve: sampleCurve(f, start, end, 5), curveMethod: 'harmonic', extremes: findExtremes(f, start, end),
    start, end, confidence: { level: 'high', summary: '', notes: [] }, attribution: '', fetchedAt: 0,
  };
}

/** Calm weather for 16 days, waves for 10; a gale on day 3. */
function conditions(): Conditions {
  const hourly: HourlyConditions[] = [];
  const start = Math.floor(T0 / HOUR) * HOUR - 6 * HOUR;
  for (let t = start; t < T0 + 16 * DAY; t += HOUR) {
    const gale = t >= T0 + 2 * DAY && t < T0 + 3 * DAY;
    const h: HourlyConditions = {
      t, temperature: 10, precipitation: 0, precipitationProbability: 5, weatherCode: gale ? 63 : 1,
      windSpeed: gale ? 70 : 12, windGusts: gale ? 95 : 20, windDirection: 270,
    };
    if (t < T0 + 10 * DAY) Object.assign(h, { waveHeight: gale ? 3.5 : 0.4, swellPeriod: 7 });
    hourly.push(h);
  }
  return { timezone: 'UTC', hourly, weatherEnd: T0 + 16 * DAY - HOUR, marineEnd: T0 + 10 * DAY - HOUR, marineAvailable: true, fetchedAt: 0 };
}

const opts = { lat: 48.65, lon: -2.03, tz: 'Europe/Paris', now: T0, days: 15, durationHours: 2 };

describe('15-day outlook', () => {
  it('returns one entry per local day, starting today', () => {
    const days = dailyOutlook(series(), conditions(), opts);
    expect(days).toHaveLength(15);
    expect(days[0].key).toBe('2026-12-16');
    expect(days[14].key).toBe('2026-12-30');
  });

  it('marks how far each forecast reaches instead of filling gaps', () => {
    const days = dailyOutlook(series(), conditions(), opts);
    expect(days[2].basis).toBe('full');
    expect(days[12].basis).toBe('no-waves');
    expect(days[12].marine.missing).toBe('not-yet');
    expect(days[12].weather.windMax).toBe(12);
  });

  it('rates a gale day below calm days and keeps it out of the best days', () => {
    const days = dailyOutlook(series(), conditions(), opts);
    const gale = days.find((d) => d.key === '2026-12-18')!;
    expect(gale.weather.gustMax).toBe(95);
    expect(gale.best?.hazards.some((h) => h.severity === 'warning')).toBe(true);
    expect(gale.top).toBe(false);
    const tops = days.filter((d) => d.top);
    expect(tops.length).toBeGreaterThan(0);
    expect(tops.length).toBeLessThanOrEqual(3);
    for (const t of tops) expect(t.score!).toBeGreaterThan(gale.score!);
  });

  it('rates on tide and daylight only while the weather is missing', () => {
    const days = dailyOutlook(series(), undefined, { ...opts, conditionsMissing: 'unavailable' });
    expect(days.every((d) => d.basis === 'tide-only')).toBe(true);
    expect(days[5].weather.missing).toBe('unavailable');
    expect(days.some((d) => d.verdict)).toBe(true);
  });

  it('leaves days past the tide prediction blank', () => {
    const days = dailyOutlook(series(10), conditions(), opts);
    const late = days[13];
    expect(late.beyondTides).toBe(true);
    expect(late.best).toBeUndefined();
    expect(late.verdict).toBeUndefined();
  });

  it('maps scores to verdicts', () => {
    expect(verdictFor(80)).toBe('Great');
    expect(verdictFor(55)).toBe('Good');
    expect(verdictFor(40)).toBe('Fair');
    expect(verdictFor(10)).toBe('Poor');
  });
});
