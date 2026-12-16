import { useState } from 'react';
import type { TideSeries } from '../lib/types';
import { fmtDay } from '../lib/time';

export function ConfidenceBadge({ series }: { series: TideSeries }) {
  const label = series.kind === 'official-prediction' ? 'Official prediction' : series.kind === 'commercial-prediction' ? 'Provider prediction' : 'Model estimate';
  return (
    <span className={`badge conf-${series.confidence.level}`} title={series.confidence.summary}>
      <i />
      {label} · {series.confidence.level} confidence
    </span>
  );
}

export function SourceDetails({ series, tz }: { series: TideSeries; tz: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="toolbar" style={{ justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="h-sub">{series.providerName}</span>
          <span className="small muted">{series.confidence.summary}</span>
        </div>
        <ConfidenceBadge series={series} />
      </div>
      <div className="small dim">
        Heights in metres above {series.datum}. Forecast covers until {fmtDay(series.end, tz, { weekday: 'short', day: 'numeric', month: 'short' })}.
        {series.station?.distanceKm !== undefined && ` Reference point ${series.station.distanceKm.toFixed(1)} km away.`}
      </div>
      <button className="btn btn-quiet" style={{ alignSelf: 'flex-start', paddingLeft: 0 }} onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? 'Hide limitations' : 'Show limitations and method'}
      </button>
      {open && (
        <ul className="small muted" style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {series.confidence.notes.map((n) => <li key={n}>{n}</li>)}
          <li>{series.attribution}</li>
        </ul>
      )}
    </div>
  );
}

export function SafetyNote({ compact = false }: { compact?: boolean }) {
  return (
    <div className="notice" role="note">
      <p><strong>Predicted tide, not safe access.</strong> {compact ? 'Wind, swell, pressure and local terrain change the real water level. Channels and sandbanks can flood well before high tide.' : 'These are astronomical tide predictions. Wind, swell, atmospheric pressure and the shape of the shore change the real water level and how fast it returns. Channels, gullies and sandbanks can cut you off well before high tide. Check local signage and official guidance, and keep a way back.'}</p>
    </div>
  );
}

export function LoadingBlock({ height = 280, label = 'Loading tide forecast' }: { height?: number; label?: string }) {
  return <div className="skeleton" style={{ height }} role="status" aria-label={label} />;
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="notice error" role="alert">
      <p>{message}</p>
      {onRetry && (
        <p>
          <button className="btn" onClick={onRetry} style={{ marginTop: 6 }}>Try again</button>
        </p>
      )}
    </div>
  );
}
