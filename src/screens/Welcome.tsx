import { useState } from 'react';
import { useStore } from '../state/store';
import { locationFromPoint, locationFromStation } from '../lib/locations';
import { loadNoaaStations } from '../lib/providers/noaa';
import { BrandMark } from '../components/Icons';

const SUGGESTIONS = [
  { label: 'Saint-Malo, France', lat: 48.655, lon: -2.03 },
  { label: 'Biarritz, France', lat: 43.49, lon: -1.57 },
  { label: 'Essaouira, Morocco', lat: 31.51, lon: -9.78 },
  { label: 'San Francisco, USA', station: '9414290' },
  { label: 'Cape Cod (Chatham), USA', station: '8447435' },
] as const;

export function Welcome() {
  const addLocation = useStore((s) => s.addLocation);
  const setTab = useStore((s) => s.setTab);
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const pick = async (s: (typeof SUGGESTIONS)[number]) => {
    setBusy(s.label);
    setError(undefined);
    try {
      if ('station' in s) {
        const st = (await loadNoaaStations()).find((x) => x.id === s.station);
        if (!st) throw new Error('Station not found');
        addLocation(await locationFromStation(st));
      } else {
        addLocation(await locationFromPoint(s.lat, s.lon, s.label.split(',')[0]));
      }
      setTab('overview');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(undefined);
    }
  };
  return (
    <div className="page">
      <div className="welcome">
        <BrandMark width={56} height={56} />
        <h1>Know when the sea goes out, and when it comes back.</h1>
        <p className="lead">Choose a stretch of coast to see the next low tide, how long the water stays out, and the best windows for the weeks ahead.</p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn btn-gold" onClick={() => setTab('locations')}>Find a beach</button>
        </div>
        <div className="field">
          <span className="label">Or start with</span>
          <div className="quick">
            {SUGGESTIONS.map((s) => (
              <button key={s.label} className="btn" onClick={() => pick(s)} disabled={!!busy}>{busy === s.label ? 'Loading…' : s.label}</button>
            ))}
          </div>
        </div>
        {error && <div className="notice error"><p>{error}</p></div>}
        <p className="small dim">Official NOAA predictions in the USA; a global ocean model with on-device harmonic analysis elsewhere. Every screen says which one you are looking at.</p>
      </div>
    </div>
  );
}
