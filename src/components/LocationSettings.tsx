import { useState } from 'react';
import type { CoastalLocation, ProviderId } from '../lib/types';
import { useStore } from '../state/store';
import { useTides } from '../state/hooks';
import { PROVIDERS, resolveSource } from '../lib/providers/registry';
import { coords } from '../lib/locations';
import { fmtTime, zonedTime } from '../lib/time';
import { IconClose } from './Icons';
import { Sheet } from './Sheet';

export function LocationSettings({ loc, onClose }: { loc: CoastalLocation; onClose(): void }) {
  const update = useStore((s) => s.updateLocation);
  const remove = useStore((s) => s.removeLocation);
  const keys = useStore((s) => s.settings.keys);
  const { timeFormat } = useStore((s) => s.settings);
  const [name, setName] = useState(loc.name);
  const raw = useTides({ ...loc, timeOffsetMin: 0 });
  const [official, setOfficial] = useState('');
  const [calMsg, setCalMsg] = useState<string>();
  const active = resolveSource(loc, keys);

  const options: { id: 'auto' | ProviderId; label: string; disabled?: string }[] = [
    { id: 'auto', label: `Automatic (currently ${PROVIDERS.find((p) => p.id === resolveSource({ ...loc, source: 'auto' }, keys))?.name})` },
    { id: 'noaa', label: 'NOAA CO-OPS', disabled: loc.kind !== 'noaa-station' ? 'Only for NOAA stations' : undefined },
    { id: 'openmeteo', label: 'Open-Meteo ocean model' },
    { id: 'worldtides', label: 'WorldTides', disabled: keys.worldtides ? undefined : 'Add a key in Settings' },
    { id: 'stormglass', label: 'Stormglass', disabled: keys.stormglass ? undefined : 'Add a key in Settings' },
  ];

  const calibrate = () => {
    setCalMsg(undefined);
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(official);
    if (!m || !raw.data) return setCalMsg('Enter the date and time of a low tide from an official table first.');
    const t = zonedTime(+m[1], +m[2], +m[3], +m[4], +m[5], loc.timezone);
    const lows = raw.data.extremes.filter((e) => e.type === 'low');
    if (!lows.length) return setCalMsg('No predicted low tides to compare with.');
    const nearest = lows.reduce((a, e) => (Math.abs(e.t - t) < Math.abs(a.t - t) ? e : a));
    const diff = Math.round((t - nearest.t) / 60_000);
    if (Math.abs(diff) > 180) return setCalMsg('That time is more than three hours from any predicted low. Check the date, or pick a low inside the forecast period.');
    update(loc.id, { timeOffsetMin: diff });
    setCalMsg(`Predicted low ${fmtTime(nearest.t, loc.timezone, timeFormat)} vs official ${fmtTime(t, loc.timezone, timeFormat)}: times now shifted by ${diff > 0 ? '+' : ''}${diff} min.`);
  };

  return (
    <Sheet title={loc.name} onClose={onClose}>
      <div className="field">
        <label className="label" htmlFor="loc-name">Name</label>
        <div className="toolbar">
          <input id="loc-name" className="input" style={{ flex: 1 }} value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn" onClick={() => update(loc.id, { name: name.trim() || loc.name })}>Rename</button>
        </div>
      </div>
      <div className="small muted" style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 14px' }}>
        <span className="dim">Position</span><span className="num">{coords(loc)}</span>
        <span className="dim">Time zone</span><span>{loc.timezone}</span>
        <span className="dim">Type</span><span>{loc.kind === 'noaa-station' ? `NOAA ${loc.noaaStationType === 'R' ? 'reference' : 'subordinate'} station ${loc.noaaStationId}` : 'Coastal point'}</span>
        <span className="dim">Tide source</span><span>{PROVIDERS.find((p) => p.id === active)?.name}</span>
        <span className="dim">Availability</span><span>{raw.data ? `Forecast to ${new Date(raw.data.end).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: loc.timezone })}, ${raw.data.confidence.level} confidence` : raw.error ?? 'Checking…'}</span>
      </div>

      <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="h-sub" style={{ marginBottom: 8 }}>Tide source</legend>
        {options.map((o) => (
          <label key={o.id} className="check" style={{ opacity: o.disabled ? 0.5 : 1, padding: '4px 0' }}>
            <input type="radio" name="source" disabled={!!o.disabled} checked={loc.source === o.id} onChange={() => update(loc.id, { source: o.id })} />
            {o.label}{o.disabled && <span className="dim small"> · {o.disabled}</span>}
          </label>
        ))}
      </fieldset>

      <div className="field">
        <span className="h-sub">Calibrate times</span>
        <p className="small muted" style={{ margin: 0 }}>
          Model estimates can run early or late at a given beach. Enter one low tide time from an official table for this exact place (for example your harbour office or hydrographic service), and every prediction is shifted to match.
        </p>
        <div className="toolbar">
          <input className="input" type="datetime-local" aria-label="Official low tide time" value={official} onChange={(e) => setOfficial(e.target.value)} />
          <button className="btn" onClick={calibrate} disabled={!raw.data}>Calibrate</button>
        </div>
        <div className="toolbar">
          <label className="label" htmlFor="offset">Offset (minutes)</label>
          <input id="offset" className="input" type="number" step={1} style={{ width: 100 }} value={loc.timeOffsetMin ?? 0} onChange={(e) => update(loc.id, { timeOffsetMin: Number(e.target.value) || 0 })} />
          {!!loc.timeOffsetMin && <button className="btn btn-quiet" onClick={() => update(loc.id, { timeOffsetMin: 0 })}>Reset</button>}
        </div>
        {calMsg && <div className="notice info"><p>{calMsg}</p></div>}
      </div>

      <div className="toolbar">
        <button className="btn" style={{ color: 'var(--danger)', borderColor: 'rgba(229,127,114,0.4)' }} onClick={() => { remove(loc.id); onClose(); }}>
          <IconClose />Remove location
        </button>
      </div>
    </Sheet>
  );
}
