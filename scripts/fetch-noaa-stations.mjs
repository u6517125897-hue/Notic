// Regenerates public/data/noaa-stations.json from NOAA CO-OPS metadata.
// Usage: node scripts/fetch-noaa-stations.mjs
import { writeFileSync, mkdirSync } from 'node:fs';

const base = 'https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json';
const [pred, wl] = await Promise.all([
  fetch(`${base}?type=tidepredictions`).then((r) => r.json()),
  fetch(`${base}?type=waterlevels`).then((r) => r.json()),
]);
// Some station names are published in capitals; present those words in title case.
const ACRONYMS = new Set(['ICWW', 'USCG', 'NOAA', 'NOS', 'AFB', 'USN', 'NAS', 'II', 'III']);
const tidy = (name) =>
  name.replace(/[A-Z][A-Z'.]{2,}/g, (w) => (ACRONYMS.has(w) ? w : w[0] + w.slice(1).toLowerCase()));
const observed = new Set(wl.stations.filter((s) => s.tidal !== false).map((s) => s.id));
const stations = pred.stations
  .filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng))
  .map((s) => [s.id, tidy(s.name), s.state || '', +s.lat.toFixed(4), +s.lng.toFixed(4), s.type === 'R' ? 'R' : 'S', observed.has(s.id) ? 1 : 0]);
mkdirSync('public/data', { recursive: true });
writeFileSync(
  'public/data/noaa-stations.json',
  JSON.stringify({ source: 'NOAA CO-OPS metadata API', generated: new Date().toISOString().slice(0, 10), fields: ['id', 'name', 'state', 'lat', 'lon', 'type', 'observed'], stations }),
);
console.log(`wrote ${stations.length} stations (${observed.size} with water-level sensors)`);
