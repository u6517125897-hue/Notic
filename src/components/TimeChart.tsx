import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { addDays, dayKey, fmtDay, fmtTime, startOfDay, type TimeFormat } from '../lib/time';

/** Chart palette: validated for the dark surface (OKLCH L 0.48–0.70, CVD ΔE ≥ 13). */
export const SERIES = ['#5FB8AC', '#C89134', '#8B7FD9'] as const;
const SURFACE = '#0F2F26';
const GRID = 'rgba(175,194,185,0.12)';
const AXIS_TEXT = '#8aa398';
const REF = '#AFC2B9';
const NIGHT = 'rgba(3,14,11,0.40)';
const HOUR = 3_600_000;

export interface ChartPoint {
  t: number;
  v: number;
}

export interface ChartSeries {
  id: string;
  label: string;
  color: string;
  kind: 'line' | 'area' | 'bars';
  points: ChartPoint[];
  /** Width of each bar in ms (bars only). */
  barMs?: number;
}

interface Props {
  title: string;
  subtitle?: ReactNode;
  series: ChartSeries[];
  from: number;
  to: number;
  tz: string;
  now: number;
  timeFormat: TimeFormat;
  fmt(v: number): string;
  /** Plot height in px, excluding the axis band. */
  height?: number;
  /** Force the y-axis to include zero. */
  zero?: boolean;
  /** Minimum y-span, so near-flat data does not look dramatic. */
  minSpan?: number;
  refs?: { v: number; label: string }[];
  markers?: { t: number; label: string }[];
  nights?: { a: number; b: number }[];
  /** Points are whole days: tooltips and the table show dates, not times. */
  daily?: boolean;
  empty?: string;
  footer?: ReactNode;
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.floor(e.contentRect.width))));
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

function nearest(points: ChartPoint[], t: number): ChartPoint | undefined {
  if (!points.length) return undefined;
  let lo = 0;
  let hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (points[mid].t <= t) lo = mid;
    else hi = mid;
  }
  return Math.abs(points[lo].t - t) <= Math.abs(points[hi].t - t) ? points[lo] : points[hi];
}

export function TimeChart(p: Props) {
  const { series, from, to, tz, now, timeFormat, fmt } = p;
  const [wrapRef, width] = useWidth();
  const [cursor, setCursor] = useState<number>();
  const [table, setTable] = useState(false);
  const plotH = p.height ?? 160;
  const pad = { l: 44, r: 12, t: p.markers?.length ? 22 : 12, b: 26 };
  const H = plotH + pad.t + pad.b;
  const iw = width - pad.l - pad.r;
  const visible = useMemo(
    () => series.map((s) => ({ ...s, points: s.points.filter((q) => q.t + (s.barMs ?? 0) > from && (s.kind === 'bars' ? q.t + (s.barMs ?? 0) <= to + 1 : q.t <= to) && Number.isFinite(q.v)) })),
    [series, from, to],
  );
  const hasData = visible.some((s) => s.points.length > 0);

  const [y0, y1] = useMemo(() => {
    const vals = visible.flatMap((s) => s.points.map((q) => q.v)).concat((p.refs ?? []).map((r) => r.v));
    if (!vals.length) return [0, 1];
    let lo = Math.min(...vals);
    let hi = Math.max(...vals);
    if (p.zero || visible.some((s) => s.kind !== 'line')) lo = Math.min(lo, 0);
    const span = Math.max(hi - lo, p.minSpan ?? 0, 1e-6);
    const mid = (hi + lo) / 2;
    if (hi - lo < span) {
      lo = Math.max(p.zero ? 0 : -Infinity, mid - span / 2);
      hi = lo + span;
    }
    const step = niceStep(hi - lo, 4);
    return [Math.floor(lo / step) * step, Math.ceil((hi + (hi - lo) * 0.04) / step) * step];
  }, [visible, p.zero, p.minSpan, p.refs]);
  const yStep = niceStep(y1 - y0, 4);
  const yTicks: number[] = [];
  for (let v = y0; v <= y1 + yStep / 2; v += yStep) yTicks.push(Math.round(v / yStep) * yStep);

  const x = (t: number) => pad.l + ((t - from) / (to - from)) * iw;
  const y = (v: number) => pad.t + (1 - (v - y0) / (y1 - y0)) * plotH;
  const base = y(Math.max(y0, Math.min(0, y1)));

  // Day ticks: label every Nth midnight so labels never collide.
  const span = to - from;
  const days: number[] = [];
  for (let d = startOfDay(from, tz); d <= to; d = addDays(d, 1, tz)) if (d >= from) days.push(d);
  const short = span <= 3.5 * 24 * HOUR;
  const labelW = short ? 64 : 46;
  const stride = Math.max(1, Math.ceil((days.length * labelW) / iw));
  const xLabels: { t: number; text: string }[] = [];
  if (short) {
    for (let d = startOfDay(from, tz); d <= to; d = addDays(d, 1, tz)) {
      if (d >= from) xLabels.push({ t: d, text: fmtDay(d, tz, { weekday: 'short', day: 'numeric' }) });
      const noon = d + 12 * HOUR;
      if (noon >= from && noon <= to && iw > 360) xLabels.push({ t: noon, text: fmtTime(noon, tz, timeFormat) });
    }
  } else {
    days.forEach((d, i) => {
      if (i % stride === 0) xLabels.push({ t: d, text: fmtDay(d, tz, stride > 3 ? { day: 'numeric', month: 'short' } : { weekday: 'short', day: 'numeric' }) });
    });
  }

  const linePath = (pts: ChartPoint[]) => {
    let d = '';
    pts.forEach((q, i) => {
      // Break the line across gaps longer than 3 hours (missing data stays missing).
      const gap = i > 0 && q.t - pts[i - 1].t > 3 * HOUR && !p.daily;
      d += `${i === 0 || gap ? 'M' : 'L'}${x(q.t).toFixed(1)},${y(q.v).toFixed(1)}`;
    });
    return d;
  };

  const tAt = (px: number) => from + ((px - pad.l) / iw) * (to - from);
  const allTimes = useMemo(() => [...new Set(visible.flatMap((s) => s.points.map((q) => q.t)))].sort((a, b) => a - b), [visible]);
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const t = tAt(((e.clientX - r.left) / r.width) * width);
    const n = nearest(allTimes.map((v) => ({ t: v, v: 0 })), t);
    setCursor(n?.t);
  };
  const key = (e: KeyboardEvent<SVGSVGElement>) => {
    if (!allTimes.length) return;
    const i = cursor === undefined ? allTimes.findIndex((t) => t >= now) : allTimes.indexOf(cursor);
    const jump = e.shiftKey ? 6 : 1;
    if (e.key === 'ArrowRight') setCursor(allTimes[Math.min(allTimes.length - 1, Math.max(0, i) + jump)]);
    else if (e.key === 'ArrowLeft') setCursor(allTimes[Math.max(0, i - jump)]);
    else if (e.key === 'Escape') setCursor(undefined);
    else return;
    e.preventDefault();
  };

  const when = (t: number) => (p.daily ? fmtDay(t, tz, { weekday: 'short', day: 'numeric', month: 'short' }) : `${fmtDay(t, tz, { weekday: 'short', day: 'numeric' })} ${fmtTime(t, tz, timeFormat)}`);
  const tip = cursor !== undefined ? visible.map((s) => ({ s, q: s.points.find((q) => q.t === cursor) })) : [];
  const tipX = cursor !== undefined ? x(cursor + (visible[0]?.barMs ?? 0) / 2) : 0;

  return (
    <section className="panel tc" aria-label={p.title}>
      <div className="tc-head">
        <div>
          <h3 className="h-sub">{p.title}</h3>
          {p.subtitle && <p className="small dim">{p.subtitle}</p>}
        </div>
        <div className="toolbar" style={{ gap: 12 }}>
          {visible.length > 1 && (
            <div className="chart-legend">
            {visible.map((s) => (
                <span key={s.id}>{s.kind === 'bars' ? <i className="sw" style={{ background: s.color }} /> : <i className="ln" style={{ borderColor: s.color }} />}{s.label}</span>
              ))}
            </div>
          )}
          {hasData && <button className="btn btn-quiet tc-tbtn" aria-pressed={table} onClick={() => setTable((v) => !v)}>{table ? 'Chart' : 'Table'}</button>}
        </div>
      </div>
      {!hasData ? (
        <div className="notice info" style={{ margin: '0 16px 14px' }}><p>{p.empty ?? 'No data for this period.'}</p></div>
      ) : table ? (
        <ChartTable series={visible} when={when} fmt={fmt} />
      ) : (
        <div ref={wrapRef} className="tc-plot">
          <svg
            width={width}
            height={H}
            viewBox={`0 0 ${width} ${H}`}
            className="tc-svg"
            role="img"
            tabIndex={0}
            aria-label={`${p.title}. Use the arrow keys to read values, or switch to the table.`}
            onPointerMove={move}
            onPointerDown={move}
            onPointerLeave={() => setCursor(undefined)}
            onKeyDown={key}
            onBlur={() => setCursor(undefined)}
          >
            {p.nights?.map((n) => {
              const a = Math.max(from, n.a);
              const b = Math.min(to, n.b);
              return b > a ? <rect key={n.a} x={x(a)} y={pad.t} width={x(b) - x(a)} height={plotH} fill={NIGHT} /> : null;
            })}
            {yTicks.map((v) => (
              <g key={v}>
                <line x1={pad.l} x2={width - pad.r} y1={y(v)} y2={y(v)} stroke={GRID} />
                <text x={pad.l - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill={AXIS_TEXT} className="num">{fmt(v).replace(/ .*$/, '')}</text>
              </g>
            ))}
            {days.map((d) => <line key={d} x1={x(d)} x2={x(d)} y1={pad.t} y2={pad.t + plotH} stroke={GRID} />)}
            {xLabels.map((l) => (
              <text key={l.t} x={x(l.t)} y={H - 8} fontSize="11" fill={AXIS_TEXT} textAnchor={x(l.t) < pad.l + 20 ? 'start' : x(l.t) > width - pad.r - 24 ? 'end' : 'middle'}>{l.text}</text>
            ))}
            {visible.map((s) =>
              s.kind === 'bars' ? (
                <g key={s.id}>
                  {s.points.map((q) => {
                    const slot = (x(q.t + (s.barMs ?? HOUR)) - x(q.t));
                    const w = Math.max(1, Math.min(24, slot - 2));
                    const cx = x(q.t) + slot / 2;
                    const top = y(Math.max(q.v, y0));
                    const h = Math.max(0, base - top);
                    const r = Math.min(4, w / 2, h);
                    const d = `M${cx - w / 2},${base}V${top + r}Q${cx - w / 2},${top} ${cx - w / 2 + r},${top}H${cx + w / 2 - r}Q${cx + w / 2},${top} ${cx + w / 2},${top + r}V${base}Z`;
                    return <path key={q.t} d={d} fill={s.color} opacity={cursor === undefined || cursor === q.t ? 1 : 0.55} />;
                  })}
                </g>
              ) : (
                <g key={s.id}>
                  {s.kind === 'area' && s.points.length > 1 && (
                    <path d={`${linePath(s.points)}L${x(s.points[s.points.length - 1].t)},${base}L${x(s.points[0].t)},${base}Z`} fill={s.color} opacity={0.1} />
                  )}
                  <path d={linePath(s.points)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                </g>
              ),
            )}
            {p.refs?.map((r) => (
              <g key={r.label}>
                <line x1={pad.l} x2={width - pad.r} y1={y(r.v)} y2={y(r.v)} stroke={REF} strokeWidth={1.5} strokeDasharray="6 4" opacity={0.7} />
                <text x={width - pad.r} y={y(r.v) - 5} textAnchor="end" fontSize="11" fill={REF} stroke={SURFACE} strokeWidth={4} paintOrder="stroke" strokeLinejoin="round">{r.label} {fmt(r.v)}</text>
              </g>
            ))}
            {p.markers?.filter((m) => m.t >= from && m.t <= to).map((m) => (
              <g key={m.t}>
                <line x1={x(m.t)} x2={x(m.t)} y1={pad.t} y2={pad.t + plotH} stroke={REF} strokeWidth={1} opacity={0.35} />
                <text x={x(m.t)} y={pad.t - 7} textAnchor={x(m.t) > width - pad.r - 30 ? 'end' : x(m.t) < pad.l + 30 ? 'start' : 'middle'} fontSize="11" fill={REF}>{m.label}</text>
              </g>
            ))}
            {now >= from && now <= to && <line x1={x(now)} x2={x(now)} y1={pad.t} y2={pad.t + plotH} stroke="#F3F0E6" strokeWidth={1} opacity={0.5} />}
            {cursor !== undefined && (
              <g pointerEvents="none">
                <line x1={tipX} x2={tipX} y1={pad.t} y2={pad.t + plotH} stroke="#F3F0E6" strokeWidth={1} opacity={0.6} />
                {tip.map(({ s, q }) => (q && s.kind !== 'bars' ? <circle key={s.id} cx={x(q.t)} cy={y(q.v)} r={4} fill={s.color} stroke={SURFACE} strokeWidth={2} /> : null))}
              </g>
            )}
          </svg>
          {cursor !== undefined && (
            <div className="chart-tip tc-tip" style={{ left: Math.min(Math.max(tipX, 80), width - 80), top: 2 }} role="status">
              <span className="t">{when(cursor)}</span>
              {tip.map(({ s, q }) => (
                <span key={s.id} className="tc-row">
                  {visible.length > 1 && <i style={{ background: s.color }} />}
                  {visible.length > 1 && <span className="dim">{s.label}</span>}
                  <strong className="num">{q ? fmt(q.v) : '—'}</strong>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      {p.footer && <div className="small dim tc-foot">{p.footer}</div>}
    </section>
  );
}

function ChartTable({ series, when, fmt }: { series: ChartSeries[]; when(t: number): string; fmt(v: number): string }) {
  const times = [...new Set(series.flatMap((s) => s.points.map((q) => q.t)))].sort((a, b) => a - b);
  const maps = series.map((s) => new Map(s.points.map((q) => [q.t, q.v])));
  return (
    <div className="table-wrap tc-table">
      <table className="data">
        <thead><tr><th>Time</th>{series.map((s) => <th key={s.id} className="r">{s.label}</th>)}</tr></thead>
        <tbody>
          {times.map((t) => (
            <tr key={t}>
              <td className="num">{when(t)}</td>
              {maps.map((m, i) => {
                const v = m.get(t);
                return <td key={series[i].id} className="r num">{v === undefined ? '—' : fmt(v)}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Sunset → next sunrise spans for shading the night. */
export function nightSpans(from: number, to: number, tz: string, sun: (dayNoon: number) => { sunrise?: number; sunset?: number; polar?: 'day' | 'night' }) {
  const out: { a: number; b: number }[] = [];
  for (let d = addDays(startOfDay(from, tz), -1, tz); d < to; d = addDays(d, 1, tz)) {
    const s = sun(d + 12 * HOUR);
    const n = sun(addDays(d, 1, tz) + 12 * HOUR);
    if (s.polar === 'night') out.push({ a: d, b: addDays(d, 1, tz) });
    else if (s.sunset !== undefined && n.sunrise !== undefined) out.push({ a: s.sunset, b: n.sunrise });
  }
  return out.filter((n) => n.b > from && n.a < to);
}

export const sameDay = (a: number, b: number, tz: string) => dayKey(a, tz) === dayKey(b, tz);
