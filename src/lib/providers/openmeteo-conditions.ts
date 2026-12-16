import type { Conditions, HourlyConditions } from '../types';
import tzlookup from '@photostructure/tz-lookup';
import { fetchJson } from './http';

const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const MARINE = 'https://marine-api.open-meteo.com/v1/marine';

type Hourly = Record<string, (number | null)[]> & { time: number[] };

interface Resp {
  timezone: string;
  hourly: Hourly;
}

const WEATHER_VARS = 'temperature_2m,apparent_temperature,precipitation,precipitation_probability,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code,is_day';
const MARINE_VARS = 'wave_height,wave_period,wave_direction,swell_wave_height,swell_wave_period,swell_wave_direction,wind_wave_height,sea_surface_temperature';

export async function fetchConditions(lat: number, lon: number): Promise<Conditions> {
  const common = `latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&timezone=auto&timeformat=unixtime&past_days=1`;
  const [wr, mr] = await Promise.allSettled([
    fetchJson<Resp>(`${FORECAST}?${common}&hourly=${WEATHER_VARS}&forecast_days=16&wind_speed_unit=kmh`, 'Open-Meteo'),
    fetchJson<Resp>(`${MARINE}?${common}&hourly=${MARINE_VARS}&forecast_days=16&cell_selection=sea`, 'Open-Meteo Marine'),
  ]);
  const w = wr.status === 'fulfilled' ? wr.value : undefined;
  const m = mr.status === 'fulfilled' ? mr.value : undefined;
  if (!w && !m) throw (wr as PromiseRejectedResult).reason;
  const v = (arr: (number | null)[] | undefined, i: number | undefined) => {
    if (i === undefined) return undefined;
    const x = arr?.[i];
    return x === null || x === undefined ? undefined : x;
  };
  const wIndex = new Map<number, number>();
  const mIndex = new Map<number, number>();
  w?.hourly.time.forEach((t, i) => wIndex.set(t, i));
  m?.hourly.time.forEach((t, i) => mIndex.set(t, i));
  const times = [...new Set([...(w?.hourly.time ?? []), ...(m?.hourly.time ?? [])])].sort((a, b) => a - b);
  let marineEnd = 0;
  let weatherEnd = 0;
  const hourly: HourlyConditions[] = times.map((ts) => {
    const t = ts * 1000;
    const wi = wIndex.get(ts);
    const mi = mIndex.get(ts);
    const h: HourlyConditions = { t };
    if (w && wi !== undefined) {
      h.temperature = v(w.hourly.temperature_2m, wi);
      h.apparentTemperature = v(w.hourly.apparent_temperature, wi);
      h.precipitation = v(w.hourly.precipitation, wi);
      h.precipitationProbability = v(w.hourly.precipitation_probability, wi);
      h.cloudCover = v(w.hourly.cloud_cover, wi);
      h.pressure = v(w.hourly.pressure_msl, wi);
      h.windSpeed = v(w.hourly.wind_speed_10m, wi);
      h.windDirection = v(w.hourly.wind_direction_10m, wi);
      h.windGusts = v(w.hourly.wind_gusts_10m, wi);
      h.weatherCode = v(w.hourly.weather_code, wi);
      h.isDay = v(w.hourly.is_day, wi) === 1;
      if (h.windSpeed !== undefined) weatherEnd = t;
    }
    if (m && mi !== undefined) {
      h.waveHeight = v(m.hourly.wave_height, mi);
      h.wavePeriod = v(m.hourly.wave_period, mi);
      h.waveDirection = v(m.hourly.wave_direction, mi);
      h.swellHeight = v(m.hourly.swell_wave_height, mi);
      h.swellPeriod = v(m.hourly.swell_wave_period, mi);
      h.swellDirection = v(m.hourly.swell_wave_direction, mi);
      h.windWaveHeight = v(m.hourly.wind_wave_height, mi);
      h.seaTemperature = v(m.hourly.sea_surface_temperature, mi);
      if (h.waveHeight !== undefined) marineEnd = t;
    }
    return h;
  });
  return {
    timezone: (w ?? m)!.timezone,
    hourly,
    weatherEnd,
    marineEnd,
    marineAvailable: marineEnd > 0,
    weatherError: w ? undefined : (wr as PromiseRejectedResult).reason?.message,
    fetchedAt: Date.now(),
  };
}

/**
 * Resolve the IANA timezone of a coordinate. An offline boundary lookup answers
 * instantly; only open-ocean results (Etc/GMT±n) fall back to the network.
 */
export async function resolveTimezone(lat: number, lon: number): Promise<string> {
  let tz: string | undefined;
  try {
    tz = tzlookup(lat, lon);
  } catch {
    tz = undefined;
  }
  if (tz && !tz.startsWith('Etc/')) return tz;
  for (const url of [
    `${MARINE}?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&timezone=auto&forecast_days=1&hourly=wave_height`,
    `${FORECAST}?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&timezone=auto&forecast_days=1&daily=sunrise`,
  ]) {
    try {
      const d = await fetchJson<{ timezone: string }>(url, 'Open-Meteo', {}, 10_000);
      if (d.timezone && d.timezone !== 'GMT') return d.timezone;
    } catch {
      /* try next */
    }
  }
  return tz ?? 'UTC';
}

export interface GeoResult {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  timezone: string;
  country?: string;
  admin1?: string;
  feature_code?: string;
}

export async function searchPlaces(query: string): Promise<GeoResult[]> {
  if (query.trim().length < 2) return [];
  const d = await fetchJson<{ results?: GeoResult[] }>(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query.trim())}&count=8&language=en&format=json`,
    'Open-Meteo Geocoding',
  );
  return d.results ?? [];
}

const WMO: Record<number, string> = {
  0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Rime fog',
  51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle',
  61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain',
  71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Showers', 81: 'Showers', 82: 'Violent showers',
  85: 'Snow showers', 86: 'Snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm, hail', 99: 'Thunderstorm, hail',
};
export const weatherLabel = (code?: number) => (code === undefined ? '—' : WMO[code] ?? '—');

export function conditionsAt(c: Conditions | undefined, t: number): HourlyConditions | undefined {
  if (!c) return undefined;
  const hour = Math.floor(t / 3_600_000) * 3_600_000;
  return c.hourly.find((h) => h.t === hour);
}

export function conditionsBetween(c: Conditions | undefined, a: number, b: number): HourlyConditions[] {
  if (!c) return [];
  const from = Math.floor(a / 3_600_000) * 3_600_000;
  return c.hourly.filter((h) => h.t >= from && h.t <= b);
}
