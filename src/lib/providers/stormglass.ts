import type { CoastalLocation, TideSeries } from '../types';
import { cosineCurve } from '../tide/curve';
import { fetchJson, ProviderError } from './http';

const DAY = 86_400_000;

interface StormglassResponse {
  data: { height: number; time: string; type: 'low' | 'high' }[];
  meta?: { datum?: string; station?: { name?: string; distance?: number; source?: string } };
  errors?: Record<string, string>;
}

/** Stormglass tide extremes. Requires the user's own API key. */
export async function fetchStormglassTides(loc: CoastalLocation, key: string, now = Date.now(), days = 10): Promise<TideSeries> {
  if (!key) throw new ProviderError('Add a Stormglass API key in Settings to use this source.', 'Stormglass');
  const start = new Date(now - DAY).toISOString();
  const end = new Date(now + days * DAY).toISOString();
  const url = `https://api.stormglass.io/v2/tide/extremes/point?lat=${loc.lat}&lng=${loc.lon}&start=${start}&end=${end}&datum=MLLW`;
  const d = await fetchJson<StormglassResponse>(url, 'Stormglass', { headers: { Authorization: key } });
  if (!d.data?.length) throw new ProviderError('Stormglass returned no tide extremes for this point.', 'Stormglass');
  const extremes = d.data.map((e) => ({ t: Date.parse(e.time), h: e.height, type: e.type }));
  const st = d.meta?.station;
  return {
    provider: 'stormglass',
    providerName: 'Stormglass',
    kind: 'commercial-prediction',
    datum: d.meta?.datum === 'MLLW' ? 'Mean Lower Low Water' : d.meta?.datum ?? 'MLLW',
    datumShort: d.meta?.datum ?? 'MLLW',
    curve: cosineCurve(extremes),
    curveMethod: 'cosine-interpolated',
    extremes,
    start: extremes[0].t,
    end: extremes[extremes.length - 1].t,
    station: st?.name ? { id: st.name, name: st.name, distanceKm: st.distance } : undefined,
    confidence: {
      level: st?.distance !== undefined && st.distance < 20 ? 'high' : 'medium',
      summary: st?.name ? `Stormglass prediction from station ${st.name}${st.distance !== undefined ? ` (${Math.round(st.distance)} km away)` : ''}.` : 'Stormglass prediction.',
      notes: [
        'Predicted astronomical tide: excludes surge, wind and pressure effects.',
        'Curve between high and low waters is cosine-interpolated.',
      ],
    },
    attribution: 'Tide data: Stormglass.io.',
    fetchedAt: Date.now(),
  };
}
