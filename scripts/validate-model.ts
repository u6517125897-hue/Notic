// Compares the Open-Meteo harmonic extension with official NOAA predictions.
// Usage: NODE_USE_ENV_PROXY=1 npx vite-node scripts/validate-model.ts
import { fetchOpenMeteoTides } from '../src/lib/providers/openmeteo-tides';
import { fetchNoaaTides } from '../src/lib/providers/noaa';
import type { CoastalLocation } from '../src/lib/types';

const sites = [
  { id: '9414290', name: 'San Francisco', lat: 37.8063, lon: -122.4659, type: 'R' as const },
  { id: '8518750', name: 'The Battery, New York', lat: 40.7006, lon: -74.0142, type: 'R' as const },
  { id: '8443970', name: 'Boston', lat: 42.3539, lon: -71.0503, type: 'R' as const },
  { id: '9447130', name: 'Seattle', lat: 47.6026, lon: -122.3393, type: 'R' as const },
  { id: '8724580', name: 'Key West', lat: 24.5508, lon: -81.8081, type: 'R' as const },
];

const median = (a: number[]) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
for (const s of sites) {
  const base: CoastalLocation = { id: s.id, name: s.name, lat: s.lat, lon: s.lon, timezone: 'UTC', kind: 'noaa-station', noaaStationId: s.id, noaaStationType: s.type, source: 'auto', addedAt: 0 };
  try {
    const [noaa, model] = await Promise.all([fetchNoaaTides(base), fetchOpenMeteoTides({ ...base, kind: 'point' })]);
    const now = Date.now();
    const lows = noaa.extremes.filter((e) => e.type === 'low' && e.t > now);
    const dt: number[] = [];
    let matched = 0;
    for (const l of lows) {
      const m = model.extremes.filter((e) => e.type === 'low').reduce((a, e) => (Math.abs(e.t - l.t) < Math.abs(a.t - l.t) ? e : a));
      if (Math.abs(m.t - l.t) < 3 * 3_600_000) { matched++; dt.push((m.t - l.t) / 60_000); }
    }
    const bias = median(dt);
    const scatter = median(dt.map((x) => Math.abs(x - bias)));
    console.log(`${s.name.padEnd(24)} lows ${lows.length}, matched ${matched}; timing bias ${bias.toFixed(0)} min, scatter ±${scatter.toFixed(0)} min; grid ${model.station?.distanceKm?.toFixed(1)} km; confidence ${model.confidence.level}`);
  } catch (e) {
    console.log(s.name, 'error', (e as Error).message);
  }
}
