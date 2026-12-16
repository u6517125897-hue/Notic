import type { CoastalLocation, TidePoint, TideSeries } from '../types';
import { fitHarmonics, predict } from '../tide/harmonic';
import { findExtremes, sampleCurve } from '../tide/curve';
import { fetchJson, haversineKm, ProviderError, utcDate } from './http';

const MARINE = 'https://marine-api.open-meteo.com/v1/marine';
const DAY = 86_400_000;
const HOUR = 3_600_000;

interface MarineResponse {
  latitude: number;
  longitude: number;
  hourly: { time: string[]; sea_level_height_msl: (number | null)[] };
  error?: boolean;
  reason?: string;
}

async function fetchSeaLevel(lat: number, lon: number, start: string, end: string): Promise<MarineResponse> {
  const url = (s: string, e: string) =>
    `${MARINE}?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&hourly=sea_level_height_msl&start_date=${s}&end_date=${e}&timezone=GMT&cell_selection=sea`;
  try {
    return await fetchJson<MarineResponse>(url(start, end), 'Open-Meteo Marine');
  } catch (e) {
    // The allowed end date moves daily; the error message names it. Retry once with it.
    const m = /to (\d{4}-\d{2}-\d{2})/.exec((e as Error).message);
    if (m && m[1] < end) return fetchJson<MarineResponse>(url(start, m[1]), 'Open-Meteo Marine');
    throw e;
  }
}

export async function fetchOpenMeteoTides(loc: CoastalLocation, now = Date.now(), days = 35): Promise<TideSeries> {
  const d = await fetchSeaLevel(loc.lat, loc.lon, utcDate(now - 380 * DAY), utcDate(now + 15 * DAY));
  const times: number[] = [];
  const heights: number[] = [];
  d.hourly.time.forEach((s, i) => {
    const v = d.hourly.sea_level_height_msl[i];
    if (v !== null && v !== undefined) {
      times.push(Date.parse(s + 'Z'));
      heights.push(v);
    }
  });
  if (times.length < 24 * 30) {
    throw new ProviderError('The Open-Meteo ocean model has no sea-level data at this point. Choose a point closer to open water.', 'Open-Meteo Marine');
  }

  // Analysis uses only the past (hindcast). The model's own forecast is kept apart
  // to validate the harmonic prediction and to show weather-driven deviations.
  const split = Math.floor(now / HOUR) * HOUR;
  const hT: number[] = [], hH: number[] = [], fT: number[] = [], fH: number[] = [];
  times.forEach((t, i) => {
    if (t < split) { hT.push(t); hH.push(heights[i]); } else { fT.push(t); fH.push(heights[i]); }
  });
  const model = fitHarmonics(hT, hH, split);
  const fn = (t: number) => predict(model, t);

  // Datum: lowest predicted level across a year ≈ lowest astronomical tide (LAT),
  // the convention of most nautical charts. Heights are expressed above it.
  let lowest = Infinity;
  for (let t = split - 365 * DAY; t < split; t += 20 * 60_000) lowest = Math.min(lowest, fn(t));
  const shifted = (t: number) => fn(t) - lowest;

  const start = now - 2 * DAY;
  const end = now + days * DAY;
  const curve = sampleCurve(shifted, start, end, 10);
  const extremes = findExtremes(shifted, start, end);

  // Validation against the model forecast (which also contains weather effects).
  let se = 0;
  fT.forEach((t, i) => (se += (fn(t) - fH[i]) ** 2));
  const holdoutRms = fT.length ? Math.sqrt(se / fT.length) : undefined;
  const meanRange = (() => {
    const lows = extremes.filter((e) => e.type === 'low').map((e) => e.h);
    const highs = extremes.filter((e) => e.type === 'high').map((e) => e.h);
    if (!lows.length || !highs.length) return 0;
    return highs.reduce((a, b) => a + b, 0) / highs.length - lows.reduce((a, b) => a + b, 0) / lows.length;
  })();

  const modelTotal: TidePoint[] = [];
  times.forEach((t, i) => {
    if (t >= start && t <= end) modelTotal.push({ t, h: heights[i] - lowest });
  });

  const gridKm = haversineKm(loc.lat, loc.lon, d.latitude, d.longitude);
  const relErr = holdoutRms !== undefined && meanRange > 0 ? holdoutRms / meanRange : 1;
  const level = gridKm < 12 && relErr < 0.08 ? 'medium' : 'low';
  const recordDays = Math.round((hT[hT.length - 1] - hT[0]) / DAY);

  return {
    provider: 'openmeteo',
    providerName: 'Open-Meteo ocean model · harmonic analysis',
    kind: 'harmonic-model',
    datum: 'the lowest predicted tide of the year (≈ LAT, estimated)',
    datumShort: '≈LAT',
    curve,
    curveMethod: 'harmonic',
    extremes,
    start,
    end,
    modelTotal,
    station: { id: `${d.latitude.toFixed(3)},${d.longitude.toFixed(3)}`, name: 'Ocean-model grid cell', distanceKm: gridKm },
    confidence: {
      level,
      summary: 'Estimated from a global ocean model, not from an official tide station.',
      notes: [
        `Harmonic analysis of ${recordDays} days of hourly modelled sea level (${model.constituents.length} constituents), extended to ${days} days ahead.`,
        `The nearest model grid cell is ${gridKm.toFixed(1)} km from this point. In bays, estuaries and behind sandbanks, real tides can arrive up to an hour later and with a different range.`,
        holdoutRms !== undefined
          ? `Agreement with the model's own 10-day forecast: ±${holdoutRms.toFixed(2)} m RMS (that forecast also includes weather effects).`
          : 'No model forecast available to validate against.',
        'Heights are relative to an estimated chart datum and may differ from official tide tables. Use them to compare days, not as absolute depths.',
        'Tested against official NOAA predictions at four US stations, model low tides came 40–100 min early, but consistently (±6–18 min). Calibrate once against an official table for your beach and the offset is corrected.',
      ],
    },
    attribution: 'Sea level: Open-Meteo Marine API (CC BY 4.0), harmonic extension computed on your device.',
    fetchedAt: Date.now(),
  };
}
