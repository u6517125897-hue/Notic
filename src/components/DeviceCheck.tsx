import { useEffect, useState } from 'react';
import { deviceReport, type DeviceReport } from '../lib/platform';

const yes = (ok: boolean, good: string, bad: string) => <span className={ok ? 'turq' : 'conf-low'}>{ok ? good : bad}</span>;

/** What this device supports, for checking an install on a phone. */
export function DeviceCheck() {
  const [r, setR] = useState<DeviceReport>();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    deviceReport().then(setR);
  }, []);
  if (!r) return null;
  const rows: [string, JSX.Element][] = [
    ['Device', <span>{r.native === 'android' ? 'Android' : r.ios ? 'iPhone or iPad' : 'Other'}</span>],
    ['Opened from', yes(r.standalone, r.native ? 'Installed app' : 'Home Screen app', 'Browser tab')],
    ['Notifications', yes(r.notifications === 'granted', 'Allowed', r.notifications === 'unsupported' ? (r.ios ? 'Need Home Screen app' : 'Not supported') : r.notifications === 'denied' ? 'Blocked' : 'Not asked yet')],
    ['Background alerts', yes(r.periodicSync, r.native ? 'Yes, app can be closed' : 'Supported', 'Calendar only')],
    ['Offline support', r.native ? yes(true, 'Built into the app', '') : yes(r.serviceWorker === 'active', 'Ready', r.serviceWorker === 'unsupported' ? 'Not supported' : 'Starting')],
    ['Saved data kept', yes(r.storagePersisted === true || r.standalone, 'Yes', 'May be cleared after 7 days unused')],
    ['Connection', yes(r.online, 'Online', 'Offline')],
    ['Phone time zone', <span>{r.timezone}</span>],
  ];
  const copy = async () => {
    const text = rows.map(([k]) => k).map((k, i) => `${k}: ${document.querySelectorAll('.device-check .v')[i]?.textContent ?? ''}`).join('\n') + `\n${r.userAgent}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="field device-check">
      <span className="h-sub">This device</span>
      <div className="small" style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 16px' }}>
        {rows.map(([k, v]) => (
          <div key={k} style={{ display: 'contents' }}>
            <span className="dim">{k}</span>
            <span className="v">{v}</span>
          </div>
        ))}
      </div>
      <div className="toolbar">
        <button className="btn btn-quiet" style={{ paddingLeft: 0 }} onClick={copy}>Copy device details</button>
        {copied && <span className="small turq">Copied</span>}
      </div>
    </div>
  );
}
