import { describe, expect, it } from 'vitest';
import { dayKey, startOfDay, zonedParts, zonedTime, addDays, tzOffset } from './time';
import { fitHarmonics, predict, CONSTITUENTS } from './tide/harmonic';
import { cosineCurve, findExtremes, levelAt, sampleCurve } from './tide/curve';
import { lowTideCycles, tideState } from './tide/analysis';
import { bestWindowForLow, coastalWindows } from './planner/windows';
import { moonIllumination, sunTimes } from './astro/astro';
import { solunarDay } from './astro/solunar';
import { scheduleFor, type Reminder } from './notify/reminders';
import { buildIcs } from './notify/ics';
import type { CoastalLocation, TideSeries } from './types';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const M2 = (CONSTITUENTS.M2 * Math.PI) / 180; // rad/h
const S2 = (CONSTITUENTS.S2 * Math.PI) / 180;
const T0 = Date.UTC(2026, 11, 16);

const synthetic = (t: number) => {
  const h = (t - T0) / HOUR;
  return 3 + 2 * Math.cos(M2 * h - 1) + 0.6 * Math.cos(S2 * h - 2);
};

function syntheticSeries(): TideSeries {
  const start = T0 - 2 * DAY;
  const end = T0 + 30 * DAY;
  return {
    provider: 'openmeteo',
    providerName: 'test',
    kind: 'harmonic-model',
    datum: 'test',
    datumShort: 'T',
    curve: sampleCurve(synthetic, start, end, 5),
    curveMethod: 'harmonic',
    extremes: findExtremes(synthetic, start, end),
    start,
    end,
    confidence: { level: 'high', summary: '', notes: [] },
    attribution: '',
    fetchedAt: 0,
  };
}

describe('time', () => {
  it('round-trips wall-clock time across DST', () => {
    const tz = 'Europe/Paris';
    const summer = zonedTime(2026, 7, 1, 9, 30, tz);
    expect(new Date(summer).toISOString()).toBe('2026-07-01T07:30:00.000Z');
    const winter = zonedTime(2026, 12, 16, 9, 30, tz);
    expect(new Date(winter).toISOString()).toBe('2026-12-16T08:30:00.000Z');
    expect(zonedParts(winter, tz).hour).toBe(9);
    expect(tzOffset(winter, tz)).toBe(HOUR);
  });
  it('computes local day boundaries', () => {
    const tz = 'America/Los_Angeles';
    const t = Date.UTC(2026, 11, 16, 5); // 21:00 on the 15th in LA
    expect(dayKey(t, tz)).toBe('2026-12-15');
    expect(new Date(startOfDay(t, tz)).toISOString()).toBe('2026-12-15T08:00:00.000Z');
    expect(dayKey(addDays(t, 1, tz), tz)).toBe('2026-12-16');
  });
});

describe('harmonic analysis', () => {
  it('recovers constituents and extrapolates', () => {
    const times: number[] = [];
    const heights: number[] = [];
    for (let t = T0 - 200 * DAY; t < T0; t += HOUR) {
      times.push(t);
      heights.push(synthetic(t) + 0.05 * Math.sin(t / 7e6));
    }
    const model = fitHarmonics(times, heights, T0);
    const m2 = model.constituents.find((c) => c.name === 'M2')!;
    expect(m2.amplitude).toBeCloseTo(2, 1);
    let maxErr = 0;
    for (let t = T0; t < T0 + 35 * DAY; t += 3 * HOUR) maxErr = Math.max(maxErr, Math.abs(predict(model, t) - synthetic(t)));
    expect(maxErr).toBeLessThan(0.1);
  });
});

describe('curve', () => {
  it('finds extremes to within a minute', () => {
    const ex = findExtremes(synthetic, T0, T0 + 2 * DAY);
    expect(ex.length).toBeGreaterThanOrEqual(7);
    for (const e of ex) {
      const d = (synthetic(e.t + 60_000) - synthetic(e.t - 60_000)) / 2;
      expect(Math.abs(d)).toBeLessThan(0.002);
    }
    expect(ex.every((e, i) => i === 0 || e.type !== ex[i - 1].type)).toBe(true);
  });
  it('cosine-interpolates between extremes', () => {
    const c = cosineCurve([
      { t: 0, h: 0, type: 'low' },
      { t: 6 * HOUR, h: 4, type: 'high' },
    ]);
    expect(levelAt(c, 3 * HOUR)).toBeCloseTo(2, 2);
    expect(levelAt(c, 2 * HOUR)).toBeCloseTo(1, 1);
  });
});

describe('tide analysis', () => {
  const s = syntheticSeries();
  it('reports direction, next low and surrounding highs', () => {
    const st = tideState(s, T0 + 3 * HOUR);
    expect(st.nextLow).toBeDefined();
    expect(st.nextLow!.t).toBeGreaterThan(T0 + 3 * HOUR);
    expect(st.direction).toBe(st.nextExtreme!.type === 'high' ? 'rising' : 'falling');
    expect(st.highAfterNextLow!.t).toBeGreaterThan(st.nextLow!.t);
  });
  it('rates the lowest lows highest and measures the low-water band', () => {
    const cycles = lowTideCycles(s);
    const lowest = cycles.reduce((a, b) => (b.low.h < a.low.h ? b : a));
    expect(['Exceptional', 'Excellent']).toContain(lowest.rating);
    // Pure cosine: water leaves the bottom quarter after one third of the flood.
    const c = cycles[5];
    expect(c.lowBandAfterMs! / c.risingMs!).toBeGreaterThan(0.28);
    expect(c.lowBandAfterMs! / c.risingMs!).toBeLessThan(0.4);
  });
  it('centres an outing window on a symmetric low', () => {
    const c = lowTideCycles(s)[4];
    const w = bestWindowForLow(s, c, 2 * HOUR);
    expect(Math.abs(w.arrive + HOUR - c.low.t)).toBeLessThanOrEqual(10 * 60_000);
    const ws = coastalWindows(s, undefined, { durationHours: 3, lat: 48.6, lon: -2, tz: 'Europe/Paris', from: T0, until: T0 + 7 * DAY });
    expect(ws.length).toBeGreaterThan(10);
    expect(ws[0].leave - ws[0].arrive).toBe(3 * HOUR);
    expect(ws.every((w) => w.conditions.available === false)).toBe(true);
  });
});

describe('astronomy', () => {
  it('computes sunrise in London on the solstice', () => {
    const st = sunTimes(Date.UTC(2026, 5, 21, 12), 51.5074, -0.1278);
    const sr = new Date(st.sunrise!);
    expect(sr.getUTCHours()).toBe(3);
    expect(sr.getUTCMinutes()).toBeGreaterThanOrEqual(38);
    expect(sr.getUTCMinutes()).toBeLessThanOrEqual(48);
  });
  it('knows a full moon', () => {
    expect(moonIllumination(Date.UTC(2024, 0, 25, 17, 54)).fraction).toBeGreaterThan(0.99);
    expect(moonIllumination(Date.UTC(2024, 1, 9, 22, 59)).fraction).toBeLessThan(0.01);
  });
  it('produces two major solunar periods most days', () => {
    const d = solunarDay(Date.UTC(2026, 11, 16), 48.6, -2);
    expect(d.periods.filter((p) => p.kind === 'major').length).toBeGreaterThanOrEqual(1);
  });
});

describe('reminders', () => {
  const s = syntheticSeries();
  const loc: CoastalLocation = { id: 'x', name: 'Test Beach', lat: 48.6, lon: -2, timezone: 'Europe/Paris', kind: 'point', source: 'auto', addedAt: 0 };
  it('schedules notifications before each low and exports ICS', () => {
    const r: Reminder = { id: 'r', locationId: 'x', kind: 'before-low', enabled: true, leadMinutes: 90, createdAt: 0 };
    const q = scheduleFor(r, loc, s, T0, { units: 'metric', timeFormat: '24h' });
    expect(q.length).toBeGreaterThan(50);
    expect(q[0].eventAt - q[0].fireAt).toBe(90 * 60_000);
    expect(q[0].body).toMatch(/Low tide at \d\d:\d\d/);
    const ics = buildIcs(q.slice(0, 3), 'Test');
    expect(ics).toContain('BEGIN:VALARM');
    expect(ics).toContain('TRIGGER:-PT90M');
  });
  it('sends evening summaries for tomorrow', () => {
    const r: Reminder = { id: 'r2', locationId: 'x', kind: 'low-tomorrow', enabled: true, atHour: 19, createdAt: 0 };
    const q = scheduleFor(r, loc, s, T0, { units: 'metric', timeFormat: '24h' });
    expect(zonedParts(q[0].fireAt, 'Europe/Paris').hour).toBe(19);
    expect(q[0].title).toContain('low tide tomorrow');
  });
});
