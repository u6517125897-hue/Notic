import { useState } from 'react';
import { useStore } from '../state/store';
import { PROVIDERS } from '../lib/providers/registry';
import { Sheet } from './Sheet';
import { DeviceCheck } from './DeviceCheck';
import { PrivacySheet } from './PrivacySheet';

export function SettingsSheet({ onClose }: { onClose(): void }) {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const [wt, setWt] = useState(settings.keys.worldtides ?? '');
  const [sg, setSg] = useState(settings.keys.stormglass ?? '');
  const [saved, setSaved] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  if (privacy) return <PrivacySheet onClose={() => setPrivacy(false)} />;
  return (
    <Sheet title="Settings" onClose={onClose}>
      <div className="field">
        <span className="h-sub">Units</span>
        <div className="seg" role="group" aria-label="Units">
          <button aria-pressed={settings.units === 'metric'} onClick={() => setSettings({ units: 'metric' })}>Metres, km/h</button>
          <button aria-pressed={settings.units === 'imperial'} onClick={() => setSettings({ units: 'imperial' })}>Feet, knots</button>
        </div>
      </div>
      <div className="field">
        <span className="h-sub">Clock</span>
        <div className="seg" role="group" aria-label="Clock format">
          <button aria-pressed={settings.timeFormat === '24h'} onClick={() => setSettings({ timeFormat: '24h' })}>24-hour</button>
          <button aria-pressed={settings.timeFormat === '12h'} onClick={() => setSettings({ timeFormat: '12h' })}>12-hour</button>
        </div>
      </div>

      <div className="field">
        <span className="h-sub">Tide data sources</span>
        <p className="small muted" style={{ margin: 0 }}>
          NOAA and Open-Meteo work without an account. For official-grade predictions outside the USA, add your own key for WorldTides or Stormglass. Keys stay on this device and go only to that provider.
        </p>
        <label className="label" htmlFor="wt">WorldTides API key</label>
        <input id="wt" className="input" value={wt} onChange={(e) => { setWt(e.target.value); setSaved(false); }} autoComplete="off" spellCheck={false} />
        <label className="label" htmlFor="sg">Stormglass API key</label>
        <input id="sg" className="input" value={sg} onChange={(e) => { setSg(e.target.value); setSaved(false); }} autoComplete="off" spellCheck={false} />
        <div className="toolbar">
          <button className="btn btn-gold" onClick={() => { setSettings({ keys: { worldtides: wt.trim() || undefined, stormglass: sg.trim() || undefined } }); setSaved(true); }}>Save keys</button>
          {saved && <span className="small turq">Saved</span>}
        </div>
      </div>

      <div className="field">
        <span className="h-sub">How the sources compare</span>
        <div className="table-wrap">
          <table className="data" style={{ fontSize: 13 }}>
            <thead><tr><th>Source</th><th>Coverage</th><th>Horizon</th><th>Cost</th></tr></thead>
            <tbody>
              {PROVIDERS.map((p) => (
                <tr key={p.id}>
                  <td style={{ whiteSpace: 'normal' }}><strong>{p.name}</strong><div className="dim small">{p.kind}</div></td>
                  <td style={{ whiteSpace: 'normal' }}>{p.coverage}</td>
                  <td style={{ whiteSpace: 'normal' }}>{p.horizon}</td>
                  <td style={{ whiteSpace: 'normal' }}>{p.cost}<div className="dim small">{p.licence}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <DeviceCheck />
      <p className="small dim" style={{ margin: 0 }}>
        No ads, no tracking. Your locations and reminders are stored only on this device.{' '}
        <button className="btn btn-quiet" style={{ padding: 0, minHeight: 0 }} onClick={() => setPrivacy(true)}>Privacy policy</button>
      </p>
    </Sheet>
  );
}
