import type { CoastalLocation, TideExtreme, TidePoint, TideSeries } from '../types';
import { cosineCurve } from '../tide/curve';
import { fetchJson, haversineKm, ProviderError } from './http';

const API = 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter';
const APP = 'LuxuryMarine';
const DAY = 86_400_000;

export interface NoaaStation {
  id: string;
  name: string;
  state: string;
  lat: number;
  lon: number;
  type: 'R' | 'S';
  observed: boolean;
}

let stationsPromise: Promise<NoaaStation[]> | undefined;

export function loadNoaaStations(): Promise<NoaaStation[]> {
  if (!stationsPromise) {
    stationsPromise = fetch(new URL('data/noaa-stations.json', document.baseURI).toString())
      .then((r) => {
        if (!r.ok) throw new Error('Station list unavailable');
        return r.json();
      })
      .then((d: { stations: [string, string, string, number, number, 'R' | 'S', number][] }) =>
        d.stations.map(([id, name, state, lat, lon, type, observed]) => ({ id, name, state, lat, lon, type, observed: observed === 1 })),
      )
      .catch((e) => {
        stationsPromise = undefined;
        throw e;
      });
  }
  return stationsPromise;
}

export function nearestStations(stations: NoaaStation[], lat: number, lon: number, n = 5, maxKm = Infinity) {
  return stations
    .map((s) => ({ station: s, km: haversineKm(lat, lon, s.lat, s.lon) }))
    .filter((x) => x.km <= maxKm)
    .sort((a, b) => a.km - b.km)
    .slice(0, n);
}

const ymd = (t: number) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');
const parseGmt = (s: string) => Date.parse(s.replace(' ', 'T') + ':00Z');

interface NoaaPredictions {
  predictions?: { t: string; v: string; type?: 'H' | 'L' }[];
  error?: { message: string };
}

async function predictions(station: string, begin: number, end: number, datum: string, interval: string) {
  const url = `${API}?product=predictions&application=${APP}&station=${station}&begin_date=${ymd(begin)}&end_date=${ymd(end)}&datum=${datum}&time_zone=gmt&interval=${interval}&units=metric&format=json`;
  const d = await fetchJson<NoaaPredictions>(url, 'NOAA CO-OPS');
  if (d.error || !d.predictions) throw new ProviderError(`NOAA CO-OPS: ${d.error?.message ?? 'no predictions'}`, 'NOAA CO-OPS');
  return d.predictions;
}

export async function fetchNoaaTides(loc: CoastalLocation, now = Date.now(), days = 35): Promise<TideSeries> {
  const station = loc.noaaStationId;
  if (!station) throw new ProviderError('This location is not a NOAA station.', 'NOAA CO-OPS');
  const begin = now - 2 * DAY;
  const end = now + days * DAY;

  let datum = 'MLLW';
  let hilo;
  try {
    hilo = await predictions(station, begin, end, datum, 'hilo');
  } catch {
    datum = 'MSL';
    hilo = await predictions(station, begin, end, datum, 'hilo');
  }
  const extremes: TideExtreme[] = hilo.map((p) => ({ t: parseGmt(p.t), h: Number(p.v), type: p.type === 'H' ? 'high' : 'low' }));

  let curve: TidePoint[] | undefined;
  let curveMethod: TideSeries['curveMethod'] = 'provider';
  if (loc.noaaStationType !== 'S') {
    try {
      const pts = await predictions(station, begin, end, datum, '15');
      curve = pts.map((p) => ({ t: parseGmt(p.t), h: Number(p.v) }));
    } catch {
      curve = undefined;
    }
  }
  if (!curve) {
    curve = cosineCurve(extremes);
    curveMethod = 'cosine-interpolated';
  }

  let observed: TidePoint[] | undefined;
  try {
    const url = `${API}?product=water_level&application=${APP}&station=${station}&date=recent&datum=${datum}&time_zone=gmt&units=metric&format=json`;
    const d = await fetchJson<{ data?: { t: string; v: string }[] }>(url, 'NOAA CO-OPS', {}, 15_000);
    observed = d.data?.filter((p) => p.v !== '').map((p) => ({ t: parseGmt(p.t), h: Number(p.v) }));
    if (observed && !observed.length) observed = undefined;
  } catch {
    observed = undefined; // most prediction stations have no live sensor
  }

  const subordinate = loc.noaaStationType === 'S';
  return {
    provider: 'noaa',
    providerName: 'NOAA CO-OPS',
    kind: 'official-prediction',
    datum: datum === 'MLLW' ? 'Mean Lower Low Water (MLLW, the US chart datum)' : 'Mean Sea Level',
    datumShort: datum,
    curve,
    curveMethod,
    extremes,
    start: begin,
    end: Math.min(end, extremes[extremes.length - 1]?.t ?? end),
    observed,
    station: { id: station, name: loc.name },
    confidence: {
      level: subordinate ? 'medium' : 'high',
      summary: subordinate
        ? 'Official NOAA prediction for a subordinate station (offsets from a reference station).'
        : 'Official NOAA harmonic prediction for this station.',
      notes: [
        'Predicted astronomical tide: does not include storm surge, wind set-up or pressure effects.',
        subordinate
          ? 'High and low water times come from NOAA. The curve between them is a cosine interpolation, so intermediate levels are approximate.'
          : 'Curve published by NOAA at 15-minute intervals.',
        observed ? 'A live water-level sensor reports here; the observed level is shown alongside the prediction.' : 'No live water-level sensor at this station.',
        'Conditions at nearby beaches can differ, especially inside bays, rivers and behind sandbanks.',
      ],
    },
    attribution: 'Tide predictions: NOAA Center for Operational Oceanographic Products and Services (public domain).',
    fetchedAt: Date.now(),
  };
}
