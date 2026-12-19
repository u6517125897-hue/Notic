import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { TideExtreme, TidePoint, TideSeries } from '../lib/types';
import { levelAt } from '../lib/tide/curve';
import { lowTideCycles } from '../lib/tide/analysis';
import { sunTimes } from '../lib/astro/astro';
import { fmtDay, fmtRelative, fmtTime, startOfDay, addDays, type TimeFormat } from '../lib/time';
import { fmtHeight, heightValue, heightUnit, type Units } from '../lib/format';

interface Props {
  series: TideSeries;
  from: number;
  to: number;
  tz: string;
  now: number;
  units: Units;
  timeFormat: TimeFormat;
  lat: number;
  lon: number;
  height?: number;
  compact?: boolean;
  showObserved?: boolean;
  showModel?: boolean;
  showLowBands?: boolean;
  title?: string;
}

const C = {
  gold: '#D4B26A',
  turq: '#8ED9CF',
  silver: '#AFC2B9',
  white: '#F3F0E6',
  grid: 'rgba(175,194,185,0.10)',
  night: 'rgba(3,14,11,0.45)',
  surface: '#0F2F26',
};

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(800);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.floor(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function niceStep(span: number, target: number) {
  const raw = span / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * pow;
}

export function TideChart(props: Props) {
  const { series, from, to, tz, now, units, timeFormat, lat, lon, compact = false, showObserved = true, showModel = false, showLowBands = true } = props;
  const [wrapRef, width] = useWidth<HTMLDivElement>();
  const height = props.height ?? (compact ? 120 : 320);
  const pad = compact ? { l: 8, r: 8, t: 10, b: 18 } : { l: 46, r: 18, t: 44, b: 34 };
  const iw = width - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const [cursor, setCursor] = useState<number | undefined>();

  const pts = useMemo(() => series.curve.filter((p) => p.t >= from - 3_600_000 && p.t <= to + 3_600_000), [series, from, to]);
  const ex = useMemo(() => series.extremes.filter((e) => e.t >= from && e.t <= to), [series, from, to]);
  const observed = showObserved ? series.observed?.filter((p) => p.t >= from && p.t <= to) : undefined;
  const model = showModel ? series.modelTotal?.filter((p) => p.t >= from && p.t <= to) : undefined;

  const [yMin, yMax] = useMemo(() => {
    const all = [...pts, ...(observed ?? []), ...(model ?? [])].map((p) => p.h);
    if (!all.length) return [0, 1];
    const lo = Math.min(...all);
    const hi = Math.max(...all);
    const span = Math.max(hi - lo, 0.2);
    return [lo - span * (compact ? 0.12 : 0.28), hi + span * (compact ? 0.12 : 0.26)];
  }, [pts, observed, model, compact]);

  const x = (t: number) => pad.l + ((t - from) / (to - from)) * iw;
  const y = (h: number) => pad.t + (1 - (h - yMin) / (yMax - yMin)) * ih;
  const tAt = (px: number) => from + ((px - pad.l) / iw) * (to - from);

  const path = (p: TidePoint[]) => p.map((q, i) => `${i ? 'L' : 'M'}${x(q.t).toFixed(1)},${y(q.h).toFixed(1)}`).join('');

  // Split the curve into falling / rising segments at each extreme.
  const segments = useMemo(() => {
    const bounds = series.extremes.filter((e) => e.t > from - 12 * 3_600_000 && e.t < to + 12 * 3_600_000);
    const out: { dir: 'rising' | 'falling'; pts: TidePoint[] }[] = [];
    const cut = [from - 3_600_000, ...bounds.map((b) => b.t).filter((t) => t > from && t < to), to + 3_600_000];
    for (let i = 0; i < cut.length - 1; i++) {
      const a = Math.max(cut[i], from);
      const b = Math.min(cut[i + 1], to);
      if (b <= a) continue;
      const seg = pts.filter((p) => p.t > a && p.t < b);
      const ha = levelAt(series.curve, a);
      const hb = levelAt(series.curve, b);
      if (ha !== undefined) seg.unshift({ t: a, h: ha });
      if (hb !== undefined) seg.push({ t: b, h: hb });
      if (seg.length < 2) continue;
      const next = bounds.find((e) => e.t >= b - 1);
      const dir = next ? (next.type === 'high' ? 'rising' : 'falling') : seg[seg.length - 1].h >= seg[0].h ? 'rising' : 'falling';
      out.push({ dir, pts: seg });
    }
    return out;
  }, [series, pts, from, to]);

  const lowBands = useMemo(() => {
    if (!showLowBands) return [];
    return lowTideCycles(series)
      .filter((c) => c.low.t >= from - 6 * 3_600_000 && c.low.t <= to + 6 * 3_600_000)
      .map((c) => ({ a: c.low.t - (c.lowBandBeforeMs ?? 0), b: c.low.t + (c.lowBandAfterMs ?? 0), c }));
  }, [series, from, to, showLowBands]);

  const nights = useMemo(() => {
    const out: { a: number; b: number }[] = [];
    for (let d = startOfDay(from, tz) - 86_400_000; d < to + 86_400_000; d = addDays(d, 1, tz)) {
      const s = sunTimes(d + 12 * 3_600_000, lat, lon);
      const next = sunTimes(addDays(d, 1, tz) + 12 * 3_600_000, lat, lon);
      if (s.polar === 'night') out.push({ a: d, b: addDays(d, 1, tz) });
      else if (s.sunset !== undefined && next.sunrise !== undefined) out.push({ a: s.sunset, b: next.sunrise });
    }
    return out.filter((n) => n.b > from && n.a < to);
  }, [from, to, tz, lat, lon]);

  const span = to - from;
  const hourStep = compact ? (span > 2 * 86_400_000 ? 24 : 6) : span <= 30 * 3_600_000 ? (width < 640 ? 6 : 3) : span <= 3 * 86_400_000 ? (width < 640 ? 12 : 6) : 24;
  const xTicks: number[] = [];
  for (let t = startOfDay(from, tz); t <= to; t += hourStep * 3_600_000) if (t >= from) xTicks.push(t);
  const midnights: number[] = [];
  for (let t = addDays(startOfDay(from, tz), 1, tz); t < to; t = addDays(t, 1, tz)) midnights.push(t);

  const yStep = niceStep(heightValue(yMax - yMin, units), compact ? 2 : 4);
  const yTicks: number[] = [];
  const toUnit = (m: number) => heightValue(m, units);
  for (let v = Math.ceil(toUnit(yMin) / yStep) * yStep; v <= toUnit(yMax); v += yStep) yTicks.push(v);
  const fromUnit = (v: number) => (units === 'imperial' ? v / 3.28084 : v);

  const nowIn = now >= from && now <= to;
  const nowLevel = levelAt(series.curve, now);
  const cursorLevel = cursor !== undefined ? levelAt(series.curve, cursor) : undefined;
  const cursorDir = cursor !== undefined ? series.extremes.find((e) => e.t > cursor)?.type : undefined;

  const svgRef = useRef<SVGSVGElement>(null);
  const onPointer = (e: PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * width;
    if (px < pad.l || px > width - pad.r) return setCursor(undefined);
    setCursor(Math.round(tAt(px) / 60_000) * 60_000);
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    const step = (e.shiftKey ? 60 : 10) * 60_000;
    const base = cursor ?? (nowIn ? now : from + span / 2);
    if (e.key === 'ArrowRight') setCursor(Math.min(to, base + step));
    else if (e.key === 'ArrowLeft') setCursor(Math.max(from, base - step));
    else if (e.key === 'Escape') setCursor(undefined);
    else return;
    e.preventDefault();
  };

  const labelFor = (e: TideExtreme) => `${fmtTime(e.t, tz, timeFormat)} · ${fmtHeight(e.h, units)}`;
  const summary = `${props.title ?? 'Tide curve'}: ${ex.map((e) => `${e.type === 'low' ? 'Low' : 'High'} ${fmtDay(e.t, tz, { weekday: 'short' })} ${labelFor(e)}`).join('; ')}`;

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <svg
        ref={svgRef}
        className="tide-chart"
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={summary}
        tabIndex={compact ? -1 : 0}
        onPointerMove={compact ? undefined : onPointer}
        onPointerDown={compact ? undefined : onPointer}
        onPointerLeave={compact ? undefined : (e) => e.pointerType === 'mouse' && setCursor(undefined)}
        onKeyDown={compact ? undefined : onKey}
      >
        <defs>
          <clipPath id={`clip-${from}`}>
            <rect x={pad.l} y={pad.t - 30} width={iw} height={ih + 30} />
          </clipPath>
        </defs>
        {/* nights */}
        {nights.map((n, i) => (
          <rect key={i} x={x(Math.max(n.a, from))} y={pad.t} width={Math.max(0, x(Math.min(n.b, to)) - x(Math.max(n.a, from)))} height={ih} fill={C.night} />
        ))}
        {/* grid */}
        {!compact && yTicks.map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={width - pad.r} y1={y(fromUnit(v))} y2={y(fromUnit(v))} stroke={C.grid} />
            <text x={pad.l - 8} y={y(fromUnit(v)) + 4} textAnchor="end" fontSize="11" fill={C.silver} opacity="0.7">
              {v.toFixed(yStep < 1 ? 1 : 0)}
            </text>
          </g>
        ))}
        {!compact && (
          <text x={pad.l - 8} y={pad.t - 14} textAnchor="end" fontSize="11" fill={C.silver} opacity="0.7">{heightUnit(units)}</text>
        )}
        {midnights.map((m) => (
          <g key={m}>
            <line x1={x(m)} x2={x(m)} y1={pad.t} y2={pad.t + ih} stroke="rgba(175,194,185,0.22)" />
            {!compact && <text x={x(m) + 6} y={pad.t + 14} fontSize="11.5" fill={C.silver}>{fmtDay(m, tz, { weekday: 'short', day: 'numeric' })}</text>}
          </g>
        ))}

        <g clipPath={`url(#clip-${from})`}>
          {/* low-water windows */}
          {lowBands.map(({ a, b, c }) => (
            <rect key={c.low.t} x={x(a)} y={pad.t} width={Math.max(0, x(b) - x(a))} height={ih} fill="rgba(212,178,106,0.07)" />
          ))}
          {/* falling / rising washes */}
          {segments.map((s, i) => (
            <path
              key={`a${i}`}
              d={`${path(s.pts)}L${x(s.pts[s.pts.length - 1].t)},${pad.t + ih}L${x(s.pts[0].t)},${pad.t + ih}Z`}
              fill={s.dir === 'rising' ? 'rgba(142,217,207,0.16)' : 'rgba(175,194,185,0.08)'}
            />
          ))}
          {model && model.length > 1 && <path d={path(model)} fill="none" stroke={C.white} strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="1 4" strokeLinecap="round" />}
          {segments.map((s, i) => (
            <path key={`l${i}`} d={path(s.pts)} fill="none" stroke={s.dir === 'rising' ? C.turq : C.silver} strokeWidth={compact ? 1.5 : 2} strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {observed && observed.length > 1 && <path d={path(observed)} fill="none" stroke={C.white} strokeWidth="1.5" />}
        </g>

        {/* direct labels for falling / rising, set inside the wash below the line */}
        {!compact && segments.map((s, i) => {
          const a = s.pts[0].t;
          const b = s.pts[s.pts.length - 1].t;
          if (x(b) - x(a) < 90) return null;
          const mid = (a + b) / 2;
          const h = levelAt(series.curve, mid);
          if (h === undefined) return null;
          const ly = (y(h) + pad.t + ih) / 2 + 4;
          if (pad.t + ih - y(h) < 40) return null;
          return (
            <text key={`d${i}`} x={x(mid)} y={ly} textAnchor="middle" fontSize="11.5" fill={s.dir === 'rising' ? C.turq : C.silver} opacity="0.85">
              {s.dir === 'rising' ? 'Rising' : 'Falling'}
            </text>
          );
        })}

        {/* extremes */}
        {ex.map((e) => (
          <g key={e.t}>
            <circle cx={x(e.t)} cy={y(e.h)} r={compact ? 3.5 : 5} fill={e.type === 'low' ? C.gold : C.silver} stroke={C.surface} strokeWidth="2" />
            {!compact && (
              <text x={x(e.t)} y={e.type === 'low' ? y(e.h) + 20 : y(e.h) - 26} textAnchor="middle" fontSize="12.5" fill={e.type === 'low' ? C.gold : C.white} fontWeight="600">
                {fmtTime(e.t, tz, timeFormat)}
                <tspan x={x(e.t)} dy="14" fontSize="11.5" fontWeight="400" fill={e.type === 'low' ? C.gold : C.silver}>{fmtHeight(e.h, units)}</tspan>
              </text>
            )}
          </g>
        ))}

        {/* now */}
        {nowIn && (
          <g>
            <line x1={x(now)} x2={x(now)} y1={pad.t - (compact ? 0 : 22)} y2={pad.t + ih} stroke={C.white} strokeOpacity="0.7" />
            {!compact && <text x={x(now)} y={pad.t - 26} textAnchor="middle" fontSize="11.5" fill={C.white}>Now</text>}
            {nowLevel !== undefined && (
              <>
                <circle cx={x(now)} cy={y(nowLevel)} r="6" fill={C.white} opacity="0.5" className="pulse" />
                <circle cx={x(now)} cy={y(nowLevel)} r="5" fill={C.white} stroke={C.surface} strokeWidth="2" />
              </>
            )}
          </g>
        )}

        {/* x axis */}
        {xTicks.map((t) => (
          <text key={t} x={x(t)} y={height - (compact ? 4 : 10)} textAnchor="middle" fontSize="11" fill={C.silver} opacity="0.75">
            {fmtTime(t, tz, timeFormat)}
          </text>
        ))}

        {/* cursor */}
        {cursor !== undefined && cursorLevel !== undefined && (
          <g pointerEvents="none">
            <line x1={x(cursor)} x2={x(cursor)} y1={pad.t} y2={pad.t + ih} stroke={C.gold} strokeOpacity="0.8" />
            <circle cx={x(cursor)} cy={y(cursorLevel)} r="5" fill={C.gold} stroke={C.surface} strokeWidth="2" />
          </g>
        )}
      </svg>
      {cursor !== undefined && cursorLevel !== undefined && (
        <div className="chart-tip" style={{ left: Math.min(Math.max(x(cursor), 80), width - 80), top: Math.max(y(cursorLevel) - 12, 60) }} role="status">
          <div className="t">{fmtDay(cursor, tz)} · {fmtTime(cursor, tz, timeFormat)} · {fmtRelative(cursor, now)}</div>
          <div className="h">{fmtHeight(cursorLevel, units)} <span className={cursorDir === 'high' ? 'turq' : 'muted'} style={{ fontWeight: 400, fontSize: 13 }}>{cursorDir === 'high' ? 'rising' : cursorDir === 'low' ? 'falling' : ''}</span></div>
        </div>
      )}
    </div>
  );
}

export function ChartLegend({ series, showObserved, showModel }: { series: TideSeries; showObserved?: boolean; showModel?: boolean }) {
  return (
    <div className="chart-legend" aria-hidden="true">
      <span><i className="ln" style={{ borderColor: '#AFC2B9' }} />Falling</span>
      <span><i className="ln" style={{ borderColor: '#8ED9CF' }} />Rising</span>
      <span><i className="sw" style={{ background: 'rgba(212,178,106,0.35)' }} />Low-water window</span>
      <span><i className="sw" style={{ background: 'rgba(3,14,11,0.9)', border: '1px solid rgba(175,194,185,0.3)' }} />Night</span>
      {showObserved && series.observed && <span><i className="ln" style={{ borderColor: '#F3F0E6' }} />Observed</span>}
      {showModel && series.modelTotal && <span><i className="ln" style={{ borderColor: 'rgba(243,240,230,0.5)', borderTopStyle: 'dotted' }} />Model incl. weather</span>}
    </div>
  );
}
