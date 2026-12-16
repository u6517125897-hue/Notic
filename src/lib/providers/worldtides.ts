import type { CoastalLocation, TideSeries } from '../types';
import { fetchJson, ProviderError } from './http';

const DAY = 86_400_000;

interface WorldTidesResponse {
  status: number;
  error?: string;
  heights?: { dt: number; height: number }[];
  extremes?: { dt: number; height: number; type: 'High' | 'Low' }[];
  responseDatum?: string;
  station?: string;
  atlas?: string;
  responseLat?: number;
  responseLon?: number;
  copyright?: string;
}

/** WorldTides v3. Requires the user's own API key (paid credits). */
export async function fetchWorldTides(loc: CoastalLocation, key: string, now = Date.now(), days = 30): Promise<TideSeries> {
  if (!key) throw new ProviderError('Add a WorldTides API key in Settings to use this source.', 'WorldTides');
  const start = Math.floor((now - DAY) / 1000);
  const url = `https://www.worldtides.info/api/v3?heights&extremes&datum=LAT&step=900&lat=${loc.lat}&lon=${loc.lon}&start=${start}&days=${days + 1}&key=${encodeURIComponent(key)}`;
  const d = await fetchJson<WorldTidesResponse>(url, 'WorldTides');
  if (d.status !== 200 || !d.heights || !d.extremes) throw new ProviderError(`WorldTides: ${d.error ?? 'no data'}`, 'WorldTides', d.status);
  const curve = d.heights.map((p) => ({ t: p.dt * 1000, h: p.height }));
  const extremes = d.extremes.map((e) => ({ t: e.dt * 1000, h: e.height, type: e.type === 'High' ? ('high' as const) : ('low' as const) }));
  return {
    provider: 'worldtides',
    providerName: 'WorldTides',
    kind: 'commercial-prediction',
    datum: d.responseDatum === 'LAT' ? 'Lowest Astronomical Tide (LAT)' : d.responseDatum ?? 'Unknown datum',
    datumShort: d.responseDatum ?? '—',
    curve,
    curveMethod: 'provider',
    extremes,
    start: curve[0]?.t ?? now,
    end: curve[curve.length - 1]?.t ?? now,
    station: d.station ? { id: d.station, name: d.station } : { id: d.atlas ?? 'atlas', name: `${d.atlas ?? 'Global'} tidal atlas` },
    confidence: {
      level: d.station ? 'high' : 'medium',
      summary: d.station ? `WorldTides prediction based on station ${d.station}.` : 'WorldTides prediction from a global tidal atlas.',
      notes: [
        'Predicted astronomical tide: excludes surge, wind and pressure effects.',
        d.station ? 'Derived from tide-station harmonics.' : 'Derived from a satellite-altimetry tidal atlas; accuracy decreases very close to shore.',
      ],
    },
    attribution: d.copyright ?? 'Tide data: WorldTides.',
    fetchedAt: Date.now(),
  };
}
