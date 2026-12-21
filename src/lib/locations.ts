import type { CoastalLocation } from './types';
import type { NoaaStation } from './providers/noaa';
import { resolveTimezone, type GeoResult } from './providers/openmeteo-conditions';

const STATE_TZ_FALLBACK = 'UTC';

/** The beach shown on first launch, before anyone has searched. Same id as picking Agadir from Welcome. */
export const DEFAULT_LOCATION: CoastalLocation = {
  id: 'pt:30.4150,-9.6050',
  name: 'Agadir',
  region: 'Souss-Massa',
  country: 'Morocco',
  lat: 30.415,
  lon: -9.605,
  timezone: 'Africa/Casablanca',
  kind: 'point',
  source: 'auto',
  addedAt: 0,
};

export function locationFromPlace(g: GeoResult): CoastalLocation {
  return {
    id: `pt:${g.latitude.toFixed(4)},${g.longitude.toFixed(4)}`,
    name: g.name,
    region: g.admin1,
    country: g.country,
    lat: g.latitude,
    lon: g.longitude,
    timezone: g.timezone || STATE_TZ_FALLBACK,
    kind: 'point',
    source: 'auto',
    addedAt: Date.now(),
  };
}

export async function locationFromStation(s: NoaaStation): Promise<CoastalLocation> {
  const timezone = await resolveTimezone(s.lat, s.lon);
  return {
    id: `noaa:${s.id}`,
    name: s.name,
    region: s.state || undefined,
    country: 'United States',
    lat: s.lat,
    lon: s.lon,
    timezone,
    kind: 'noaa-station',
    noaaStationId: s.id,
    noaaStationType: s.type,
    source: 'auto',
    addedAt: Date.now(),
  };
}

export async function locationFromPoint(lat: number, lon: number, name?: string): Promise<CoastalLocation> {
  const timezone = await resolveTimezone(lat, lon);
  return {
    id: `pt:${lat.toFixed(4)},${lon.toFixed(4)}`,
    name: name ?? `Coast ${Math.abs(lat).toFixed(3)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(3)}°${lon >= 0 ? 'E' : 'W'}`,
    lat,
    lon,
    timezone,
    kind: 'point',
    source: 'auto',
    addedAt: Date.now(),
  };
}

export function coords(l: { lat: number; lon: number }) {
  return `${Math.abs(l.lat).toFixed(3)}°${l.lat >= 0 ? 'N' : 'S'}, ${Math.abs(l.lon).toFixed(3)}°${l.lon >= 0 ? 'E' : 'W'}`;
}
