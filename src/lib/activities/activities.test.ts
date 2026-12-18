import { describe, expect, it } from 'vitest';
import { angleBetween, circularMean, estimateFacing, tideAt, windRelation } from './shore';
import { surfDays, surfHour, surfHours } from './surf';
import { fishingDays } from './fishing';
import { GLOSSARY, glossaryEntry, searchGlossary } from '../glossary';
import { findExtremes, sampleCurve } from '../tide/curve';
import type { Conditions, HourlyConditions, TideSeries } from '../types';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const T0 = Date.UTC(2026, 11, 18, 0);
const tideFn = (t: number) => 2 + 1.5 * Math.cos(((t - T0) / HOUR) * ((2 * Math.PI) / 12.42));
const series: TideSeries = {
  provider: 'openmeteo', providerName: 't', kind: 'harmonic-model', datum: 't', datumShort: 'T',
  curve: sampleCurve(tideFn, T0 - DAY, T0 + 20 * DAY, 10), curveMethod: 'harmonic', extremes: findExtremes(tideFn, T0 - DAY, T0 + 20 * DAY),
  start: T0 - DAY, end: T0 + 20 * DAY, confidence: { level: 'high', summary: '', notes: [] }, attribution: '', fetchedAt: 0,
};

describe('shore geometry', () => {
  it('measures angles across north', () => {
    expect(angleBetween(350, 10)).toBe(20);
    expect(angleBetween(90, 270)).toBe(180);
  });
  it('averages directions on the circle', () => {
    expect(circularMean([350, 10])).toBeCloseTo(0, 5);
    expect(circularMean([270, 290], [1, 1])).toBeCloseTo(280, 5);
  });
  it('classifies wind against a west-facing beach', () => {
    expect(windRelation(270, 270)).toBe('onshore');
    expect(windRelation(90, 270)).toBe('offshore');
    expect(windRelation(0, 270)).toBe('cross-shore');
    expect(windRelation(60, 270)).toBe('cross-offshore');
  });
  it('estimates the beach facing from where waves arrive', () => {
    const hourly: HourlyConditions[] = Array.from({ length: 48 }, (_, i) => ({ t: T0 + i * HOUR, waveHeight: 1, waveDirection: i % 2 ? 290 : 270 }));
    const c = { timezone: 'UTC', hourly, weatherEnd: 0, marineEnd: T0 + 47 * HOUR, marineAvailable: true, fetchedAt: 0 } as Conditions;
    expect(estimateFacing(c)).toBeCloseTo(280, 0);
  });
  it('reads tide stage and flow', () => {
    const high = series.extremes.find((e) => e.type === 'high' && e.t > T0 + HOUR)!;
    const atHigh = tideAt(series, high.t - 5 * 60_000)!;
    expect(atHigh.stage).toBeGreaterThan(0.95);
    expect(atHigh.flow).toBeLessThan(0.2);
    const mid = tideAt(series, high.t - 3.1 * HOUR)!;
    expect(mid.rising).toBe(true);
    expect(mid.flow).toBeGreaterThan(0.9);
  });
});

describe('surf rating', () => {
  const base: HourlyConditions = { t: T0 + 10 * HOUR, waveHeight: 1.4, swellHeight: 1.2, swellPeriod: 12, swellDirection: 280, waveDirection: 280, windSpeed: 12, windDirection: 90, windWaveHeight: 0.2 };
  it('rates clean groundswell with offshore wind highly for an intermediate', () => {
    const r = surfHour(base, { level: 'intermediate', facing: 280, daylight: true })!;
    expect(r.windRelation).toBe('offshore');
    expect(r.label).toBe('Very good');
  });
  it('marks strong onshore wind as poor', () => {
    const r = surfHour({ ...base, windSpeed: 35, windDirection: 280, windWaveHeight: 1.1 }, { level: 'intermediate', facing: 280, daylight: true })!;
    expect(['Poor', 'Fair']).toContain(r.label);
    expect(r.score).toBeLessThan(4);
  });
  it('flags waves too big for a beginner and too small for an advanced surfer', () => {
    expect(surfHour({ ...base, waveHeight: 2.5 }, { level: 'beginner', facing: 280, daylight: true })!.label).toBe('Too big');
    expect(surfHour({ ...base, waveHeight: 0.5 }, { level: 'advanced', facing: 280, daylight: true })!.label).toBe('Flat');
  });
  it('scores zero in the dark and skips hours with no wave forecast', () => {
    expect(surfHour(base, { level: 'intermediate', facing: 280, daylight: false })!.score).toBe(0);
    expect(surfHour({ t: 0 }, { level: 'intermediate', daylight: true })).toBeUndefined();
  });
  it('finds the best daylight session', () => {
    const hourly: HourlyConditions[] = Array.from({ length: 48 }, (_, i) => {
      const t = T0 + i * HOUR;
      const morning = (i % 24) >= 8 && (i % 24) <= 11;
      return { ...base, t, windSpeed: morning ? 6 : 30, windDirection: morning ? 90 : 280 };
    });
    const c = { timezone: 'UTC', hourly, weatherEnd: T0 + 47 * HOUR, marineEnd: T0 + 47 * HOUR, marineAvailable: true, fetchedAt: 0 } as Conditions;
    const hours = surfHours(c, series, { level: 'intermediate', facing: 280, lat: 30.4, lon: -9.6, tz: 'UTC', from: T0 });
    const days = surfDays(hours, { tz: 'UTC', from: T0, days: 2 });
    expect(days[0].best).toBeDefined();
    expect(new Date(days[0].best!.start).getUTCHours()).toBe(8);
    expect(new Date(days[0].best!.end).getUTCHours()).toBe(12);
    expect(days[0].best!.end - days[0].best!.start).toBeLessThanOrEqual(4 * HOUR);
  });
});

describe('fishing rating', () => {
  it('rates each hour and picks at most two windows a day', () => {
    const days = fishingDays(series, undefined, { lat: 30.4, lon: -9.6, tz: 'UTC', from: T0, days: 5 });
    expect(days).toHaveLength(5);
    for (const d of days) {
      expect(d.hours).toHaveLength(24);
      expect(d.windows.length).toBeLessThanOrEqual(2);
      for (const w of d.windows) expect(w.end).toBeGreaterThan(w.start);
      expect(d.weather).toBe(false);
    }
  });
  it('rewards dawn and penalises a gale', () => {
    const calm = fishingDays(series, undefined, { lat: 30.4, lon: -9.6, tz: 'UTC', from: T0, days: 1 })[0];
    const dawn = calm.hours.find((h) => h.reasons.includes('Dawn'));
    expect(dawn).toBeDefined();
    const hourly: HourlyConditions[] = Array.from({ length: 30 }, (_, i) => ({ t: T0 + i * HOUR, windGusts: 80, waveHeight: 3.5 }));
    const gale = { timezone: 'UTC', hourly, weatherEnd: T0 + 29 * HOUR, marineEnd: T0 + 29 * HOUR, marineAvailable: true, fetchedAt: 0 } as Conditions;
    const stormy = fishingDays(series, gale, { lat: 30.4, lon: -9.6, tz: 'UTC', from: T0, days: 1 })[0];
    const same = stormy.hours.find((h) => h.t === dawn!.t)!;
    expect(same.score).toBeLessThan(dawn!.score - 4);
    expect(same.warnings).toContain('Strong gusts');
  });
});

describe('glossary', () => {
  it('has unique ids and valid cross-references', () => {
    const ids = GLOSSARY.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of GLOSSARY) for (const s of e.see ?? []) expect(glossaryEntry(s), `${e.id} → ${s}`).toBeDefined();
  });
  it('finds terms by name, abbreviation and text', () => {
    expect(searchGlossary('LAT')[0].id).toBe('lat');
    expect(searchGlossary('springs')[0].id).toBe('spring');
    expect(searchGlossary('wetsuit').map((e) => e.id)).toContain('sea-temperature');
  });
});
