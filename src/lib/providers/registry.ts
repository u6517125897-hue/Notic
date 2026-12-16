import type { CoastalLocation, ProviderId, TideSeries } from '../types';
import { shiftSeriesTimes } from '../tide/curve';
import { cached } from './cache';
import { fetchNoaaTides } from './noaa';
import { fetchOpenMeteoTides } from './openmeteo-tides';
import { fetchStormglassTides } from './stormglass';
import { fetchWorldTides } from './worldtides';
import { fetchConditions } from './openmeteo-conditions';

export interface ApiKeys {
  worldtides?: string;
  stormglass?: string;
}

export interface ProviderInfo {
  id: ProviderId;
  name: string;
  coverage: string;
  horizon: string;
  cost: string;
  licence: string;
  needsKey: boolean;
  kind: string;
}

/** Evaluation of the tide data sources this app can use. */
export const PROVIDERS: ProviderInfo[] = [
  {
    id: 'noaa',
    name: 'NOAA CO-OPS',
    coverage: 'USA and territories: about 3,500 prediction stations',
    horizon: 'Years ahead (the app loads 35 days)',
    cost: 'Free, no key',
    licence: 'US public domain',
    needsKey: false,
    kind: 'Official harmonic predictions, plus observed water level at about 240 sensors',
  },
  {
    id: 'openmeteo',
    name: 'Open-Meteo ocean model',
    coverage: 'Global open water, about 8 km grid',
    horizon: 'About 10-day model forecast; 35 days by on-device harmonic analysis',
    cost: 'Free for non-commercial use; commercial plans available',
    licence: 'CC BY 4.0',
    needsKey: false,
    kind: 'Modelled sea level. Lower confidence close to shore.',
  },
  {
    id: 'worldtides',
    name: 'WorldTides',
    coverage: 'Global: stations plus tidal atlas',
    horizon: 'Up to a year ahead',
    cost: 'Paid credits (small one-off packs), your own key',
    licence: 'Commercial terms; no redistribution',
    needsKey: true,
    kind: 'Harmonic predictions from stations and satellite altimetry',
  },
  {
    id: 'stormglass',
    name: 'Stormglass',
    coverage: 'Global, from the nearest station',
    horizon: 'About 10 days per request',
    cost: 'Free tier of 10 requests a day; paid plans',
    licence: 'Commercial terms',
    needsKey: true,
    kind: 'Station-based high/low predictions',
  },
];

export function resolveSource(loc: CoastalLocation, keys: ApiKeys): ProviderId {
  if (loc.source !== 'auto') return loc.source;
  if (loc.kind === 'noaa-station') return 'noaa';
  if (keys.worldtides) return 'worldtides';
  return 'openmeteo';
}

const HOUR = 3_600_000;
const TTL: Record<ProviderId, number> = { noaa: 12 * HOUR, openmeteo: 6 * HOUR, worldtides: 24 * HOUR, stormglass: 24 * HOUR };

export async function loadTides(loc: CoastalLocation, keys: ApiKeys, force = false): Promise<TideSeries> {
  const source = resolveSource(loc, keys);
  const key = `tides:v2:${source}:${loc.noaaStationId ?? `${loc.lat.toFixed(3)},${loc.lon.toFixed(3)}`}`;
  const series = await cached(
    key,
    TTL[source],
    () => {
      switch (source) {
        case 'noaa':
          return fetchNoaaTides(loc);
        case 'worldtides':
          return fetchWorldTides(loc, keys.worldtides ?? '');
        case 'stormglass':
          return fetchStormglassTides(loc, keys.stormglass ?? '');
        default:
          return fetchOpenMeteoTides(loc);
      }
    },
    force,
  );
  return applyCalibration(series, loc.timeOffsetMin ?? 0);
}

export function applyCalibration(series: TideSeries, offsetMin: number): TideSeries {
  if (!offsetMin) return series;
  const ms = offsetMin * 60_000;
  return {
    ...series,
    curve: shiftSeriesTimes(series.curve, ms),
    extremes: shiftSeriesTimes(series.extremes, ms),
    modelTotal: series.modelTotal && shiftSeriesTimes(series.modelTotal, ms),
    confidence: {
      ...series.confidence,
      notes: [...series.confidence.notes, `Times shifted by ${offsetMin > 0 ? '+' : ''}${offsetMin} min (your local calibration).`],
    },
  };
}

export function loadConditions(lat: number, lon: number, force = false) {
  return cached(`conditions:v1:${lat.toFixed(2)},${lon.toFixed(2)}`, 1 * HOUR, () => fetchConditions(lat, lon), force);
}
