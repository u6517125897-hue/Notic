import { useMemo, useState } from 'react';
import type { CoastalLocation, Conditions, TideSeries } from '../lib/types';
import type { Units } from '../lib/format';
import { compass, fmtHeight, fmtTemp } from '../lib/format';
import { addDays, fmtDay, fmtTime, HOUR, startOfDay, type TimeFormat } from '../lib/time';
import { levelAt } from '../lib/tide/curve';
import { lowTideCycles, tideState } from '../lib/tide/analysis';
import { conditionsAt, weatherLabel } from '../lib/providers/openmeteo-conditions';
import { sunTimes } from '../lib/astro/astro';
import { IconChevronLeft, IconChevronRight } from './Icons';

// The Overview dial: the tide, the weather and the sea at one moment, around a 24-hour ring.
// The ring shows daylight, the low-water windows and the time shown; a slider and a day strip
// move the moment through the next week.

const C = 165;
const R_RING = 154;
const DAYS = 7;

function pt(r: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [C + r * Math.sin(a), C - r * Math.cos(a)];
}
function arc(r: number, a0: number, a1: number): string {
  if (a1 - a0 >= 359.99) a1 = a0 + 359.99;
  if (a1 <= a0) return '';
  const [x0, y0] = pt(r, a0);
  const [x1, y1] = pt(r, a1);
  return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
}
const clampH = (h: number) => Math.max(0, Math.min(24, h));

function speedParts(kmh: number | undefined, units: Units): [string, string] {
  if (kmh === undefined) return ['—', ''];
  return units === 'imperial' ? [String(Math.round(kmh / 1.852)), 'kn'] : [String(Math.round(kmh)), 'km/h'];
}
function durWords(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000));
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return h > 0 ? `${h} h ${String(mm).padStart(2, '0')} min` : `${mm} min`;
}

interface Props {
  loc: CoastalLocation;
  series: TideSeries;
  cond?: Conditions;
  now: number;
  units: Units;
  timeFormat: TimeFormat;
}

export function Binnacle({ loc, series, cond, now, units, timeFormat }: Props) {
  const tz = loc.timezone;
  const [day, setDay] = useState(0);
  /** Hours since the start of the chosen day; null follows the clock. */
  const [hour, setHour] = useState<number | null>(null);

  const today = startOfDay(now, tz);
  const dayStart = day === 0 ? today : startOfDay(addDays(today + 12 * HOUR, day, tz), tz);
  const nowHour = (now - today) / HOUR;
  const h = hour ?? nowHour;
  const T = dayStart + h * HOUR;
  const live = hour === null && day === 0;
  const t = (x: number) => fmtTime(x, tz, timeFormat);

  const windows = useMemo(
    () =>
      lowTideCycles(series)
        .filter((c) => c.lowBandAfterMs !== undefined && c.lowBandBeforeMs !== undefined)
        .map((c) => ({ low: c.low, rating: c.rating, start: c.low.t - c.lowBandBeforeMs!, end: c.low.t + c.lowBandAfterMs! })),
    [series],
  );

  const st = tideState(series, T);
  const level = levelAt(series.curve, T);
  const inWin = windows.find((w) => T >= w.start && T <= w.end);
  const nextWin = windows.find((w) => w.low.t > T);
  const c = conditionsAt(cond, T);
  const sun = sunTimes(dayStart + 12 * HOUR, loc.lat, loc.lon);

  const angle = (x: number) => ((x - dayStart) / HOUR) * 15;
  const dayArc = sun.sunrise && sun.sunset ? arc(R_RING, Math.max(0, angle(sun.sunrise)), Math.min(360, angle(sun.sunset))) : sun.polar === 'day' ? arc(R_RING, 0, 360) : '';
  const lowArcs = windows
    .filter((w) => w.end > dayStart && w.start < dayStart + 24 * HOUR)
    .map((w) => arc(R_RING, Math.max(0, angle(w.start)), Math.min(360, angle(w.end))))
    .join(' ');
  const [dotX, dotY] = pt(R_RING, h * 15);

  let headline = 'No low tide in the forecast period';
  let sub = '';
  if (inWin) {
    headline = `Low water now, at ${t(inWin.low.t)}`;
    sub = `The water stays near its lowest until about ${t(inWin.end)}.${st.nextHigh ? ` High water at ${t(st.nextHigh.t)}.` : ''}`;
  } else if (nextWin) {
    headline = `Low water at ${t(nextWin.low.t)}`;
    const when = nextWin.low.t - T < 24 * HOUR ? `in ${durWords(nextWin.low.t - T)}` : fmtDay(nextWin.low.t, tz, { weekday: 'long' });
    sub = `${st.direction === 'rising' ? 'Rising' : 'Falling'}, low water ${when}. Near its lowest from ${t(nextWin.start)} to ${t(nextWin.end)}.`;
  }
  const focus = inWin ?? nextWin;

  const [windV, windU] = speedParts(c?.windSpeed, units);
  const temp = c?.temperature !== undefined ? fmtTemp(c.temperature, units).replace('°C', '°') : '—';
  const sky = c?.weatherCode !== undefined ? weatherLabel(c.weatherCode) : '';
  const wave = c?.waveHeight !== undefined ? fmtHeight(c.waveHeight, units, 1) : '—';
  const period = c?.wavePeriod !== undefined ? `${Math.round(c.wavePeriod)} s from ${compass(c.waveDirection)}` : cond && !cond.marineAvailable ? 'No wave model' : '';
  const timeText = t(T);
  const trend = st.direction ?? '';

  const days = useMemo(() => {
    return Array.from({ length: DAYS }, (_, i) => {
      const ds = i === 0 ? today : startOfDay(addDays(today + 12 * HOUR, i, tz), tz);
      const s = sunTimes(ds + 12 * HOUR, loc.lat, loc.lon);
      const rise = s.sunrise ?? ds;
      const set = s.sunset ?? ds + 24 * HOUR;
      const w = windows.find((x) => x.end >= rise && x.start <= set && x.low.t >= ds - 6 * HOUR && x.low.t < ds + 30 * HOUR);
      return { i, ds, wd: fmtDay(ds, tz, { weekday: 'short' }), dn: fmtDay(ds, tz, { day: 'numeric' }), long: fmtDay(ds, tz, { weekday: 'long', day: 'numeric', month: 'long' }), low: w ? t(w.low.t) : '—' };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today, windows, tz, timeFormat, loc.lat, loc.lon]);

  const dialLabel = `Conditions at ${timeFormat === '24h' ? timeText : timeText.toLowerCase()}: tide ${fmtHeight(level, units)}${trend ? ` and ${trend}` : ''}, air ${temp}, wind ${windV} ${windU} from the ${compass(c?.windDirection)}, waves ${wave}.`;
  const pillW = timeFormat === '24h' ? 70 : 96;

  const step = (d: number) => setHour(clampH(Math.round((h + d) * 4) / 4));

  return (
    <section className="binnacle" aria-labelledby="binnacle-title">
      <div className="bn-dial-wrap">
        <svg className="bn-dial" viewBox="0 0 330 330" role="img" aria-label={dialLabel}>
          <circle cx={C} cy={C} r={163} className="bn-face" />
          <circle cx={C} cy={C} r={R_RING} fill="none" className="bn-track" strokeWidth={10} />
          {dayArc && <path d={dayArc} fill="none" className="bn-day" strokeWidth={10} />}
          {lowArcs && <path d={lowArcs} fill="none" className="bn-low" strokeWidth={10} />}
          {h > 0.05 && <path d={arc(145, 0, h * 15)} fill="none" className="bn-prog" strokeWidth={2} strokeLinecap="round" />}
          {Array.from({ length: 24 }, (_, i) => {
            const [xa, ya] = pt(141, i * 15);
            const [xb, yb] = pt(141 - (i % 3 === 0 ? 6 : 3), i * 15);
            return <line key={i} x1={xa} y1={ya} x2={xb} y2={yb} className="bn-tick" strokeWidth={i % 3 === 0 ? 1.2 : 0.7} />;
          })}
          {[0, 6, 12, 18].map((hr) => {
            const [x, y] = pt(124, hr * 15);
            return <text key={hr} x={x} y={y + 4} textAnchor="middle" className="bn-hour">{String(hr).padStart(2, '0')}</text>;
          })}
          <circle cx={C} cy={C} r={112} className="bn-inner" />
          {[45, 135].map((d) => {
            const [x0, y0] = pt(112, d);
            const [x1, y1] = pt(112, d + 180);
            return <line key={d} x1={x0} y1={y0} x2={x1} y2={y1} className="bn-cross" />;
          })}
          <g textAnchor="middle">
            <text x={C} y={80} className="bn-k">Air</text>
            <text x={C} y={110} className="bn-v">{temp}</text>
            <text x={C} y={128} className="bn-s">{sky}</text>
            <text x={101} y={152} className="bn-k">Wind</text>
            <text x={101} y={180} className="bn-v bn-v-sm">{windV}</text>
            <text x={101} y={198} className="bn-s">{windU} {compass(c?.windDirection)}</text>
            <text x={229} y={152} className="bn-k">Waves</text>
            <text x={229} y={180} className="bn-v bn-v-sm">{wave}</text>
            <text x={229} y={198} className="bn-s">{period.replace(/ from .*/, '')}</text>
            <text x={C} y={226} className="bn-k">Tide</text>
            <text x={C} y={256} className="bn-v">{fmtHeight(level, units)}</text>
            <text x={C} y={273} className="bn-s">{trend}</text>
          </g>
          <rect x={C - pillW / 2} y={150} width={pillW} height={30} rx={15} className="bn-pill" />
          <text x={C} y={170.5} textAnchor="middle" className="bn-pill-t">{timeText}</text>
          <circle cx={dotX} cy={dotY} r={7} className="bn-dot" strokeWidth={3} />
        </svg>
        <div className="bn-legend" aria-hidden="true">
          <span><i className="sw low" />Low water</span>
          <span><i className="sw day" />Daylight</span>
          <span><i className="dot" />Time shown</span>
        </div>
      </div>

      <div className="bn-side">
        <div className="bn-head">
          <p className="bn-when">{live ? 'Now' : fmtDay(dayStart, tz, { weekday: 'long', day: 'numeric', month: 'long' }) + ', ' + timeText}</p>
          {!live && (
            <button className="btn btn-outline-gold" onClick={() => { setDay(0); setHour(null); }}>Back to now</button>
          )}
        </div>
        <h1 id="binnacle-title" className="bn-headline">{headline}</h1>
        {sub && <p className="bn-sub">{sub}</p>}
        {focus && (
          <p className="bn-meta">
            {fmtHeight(focus.low.h, units)} above {series.datumShort} <span className={`badge rate-${focus.rating}`}>{focus.rating} low</span>
          </p>
        )}

        <div className="bn-scrub">
          <button className="icon-btn round" aria-label="One hour earlier" onClick={() => step(-1)} disabled={h <= 0}><IconChevronLeft /></button>
          <div className="bn-range">
            <label htmlFor="bn-hour" className="sr-only">Time of day</label>
            <input
              id="bn-hour"
              type="range"
              min={0}
              max={23.75}
              step={0.25}
              value={Math.min(23.75, Math.round(h * 4) / 4)}
              aria-valuetext={timeText}
              onChange={(e) => setHour(parseFloat(e.target.value))}
            />
            <div className="bn-scale" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>
          </div>
          <button className="icon-btn round" aria-label="One hour later" onClick={() => step(1)} disabled={h >= 23.75}><IconChevronRight /></button>
        </div>

        <div className="bn-days">
          <p className="label" id="bn-days-label">Low water by day</p>
          <div className="bn-daygrid" role="group" aria-labelledby="bn-days-label">
            {days.map((d) => (
              <button
                key={d.i}
                className="bn-daybtn"
                aria-pressed={d.i === day}
                aria-label={`${d.long}, low water ${d.low}`}
                onClick={() => { if (d.i === day) return; setDay(d.i); if (hour === null) setHour(Math.round(nowHour * 4) / 4); }}
              >
                <span className="wd">{d.wd}</span>
                <span className="dn">{d.dn}</span>
                <span className="lw num">{d.low}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
