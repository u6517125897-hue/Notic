import { useMemo, useState } from 'react';
import type { CoastalLocation, Conditions, TideSeries } from '../lib/types';
import type { Units } from '../lib/format';
import { compass, fmtHeight } from '../lib/format';
import { addDays, fmtDay, fmtTime, HOUR, startOfDay, type TimeFormat } from '../lib/time';
import { levelAt } from '../lib/tide/curve';
import { lowTideCycles, tideState } from '../lib/tide/analysis';
import { conditionsAt } from '../lib/providers/openmeteo-conditions';
import { moonIllumination, moonPhaseName, moonTimes, sunTimes } from '../lib/astro/astro';
import { fishingDays, type FishLabel } from '../lib/activities/fishing';
import { useStore } from '../state/store';

// The Overview watch: a traditional 12-hour face with the next 12 hours drawn around the
// bezel (low water, fishing, daylight), a compass rose with north up and the wind arrow,
// a small tide gauge at 9 and tonight's moon at 3.

const C = 165;
const DAYS = 7;
const COMPASS_WORDS: Record<string, string> = {
  N: 'north', NNE: 'north-northeast', NE: 'northeast', ENE: 'east-northeast', E: 'east', ESE: 'east-southeast', SE: 'southeast', SSE: 'south-southeast',
  S: 'south', SSW: 'south-southwest', SW: 'southwest', WSW: 'west-southwest', W: 'west', WNW: 'west-northwest', NW: 'northwest', NNW: 'north-northwest',
};

function pt(cx: number, cy: number, r: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
}
function arc(r: number, a0: number, sweep: number): string {
  if (sweep <= 0.2) return '';
  sweep = Math.min(sweep, 359.9);
  const [x0, y0] = pt(C, C, r, a0);
  const [x1, y1] = pt(C, C, r, a0 + sweep);
  return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 ${sweep > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
}
/** The lit part of the moon as seen from Earth; phase 0 new, 0.5 full. */
export function moonLitPath(cx: number, cy: number, r: number, phase: number): string {
  const k = Math.cos(phase * 2 * Math.PI);
  const waxing = phase < 0.5;
  const rx = Math.abs(k) * r;
  return `M${cx},${cy - r} A${r},${r} 0 0 ${waxing ? 1 : 0} ${cx},${cy + r} A${rx},${r} 0 0 ${k > 0 === waxing ? 0 : 1} ${cx},${cy - r}Z`;
}
function durWords(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000));
  const h = Math.floor(m / 60);
  return h > 0 ? `${h} h ${String(m % 60).padStart(2, '0')} min` : `${m % 60} min`;
}
const fishChip = (l: FishLabel) => (l === 'Excellent' ? 'v-Great' : l === 'Good' ? 'v-Good' : l === 'Fair' ? 'v-Fair' : 'v-Poor');
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

interface Props {
  loc: CoastalLocation;
  series: TideSeries;
  cond?: Conditions;
  now: number;
  units: Units;
  timeFormat: TimeFormat;
}

export function Watch({ loc, series, cond, now, units, timeFormat }: Props) {
  const tz = loc.timezone;
  const setTab = useStore((s) => s.setTab);
  const setView = useStore((s) => s.setMarineView);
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
  const bucket = Math.floor(now / (30 * 60_000));
  const fish = useMemo(
    () => fishingDays(series, cond, { lat: loc.lat, lon: loc.lon, tz, from: today, days: DAYS + 1 }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [series, cond, loc.lat, loc.lon, tz, today, bucket],
  );

  // ----- the moment shown
  const st = tideState(series, T);
  const level = levelAt(series.curve, T);
  const inWin = windows.find((w) => T >= w.start && T <= w.end);
  const nextWin = windows.find((w) => w.low.t > T);
  const c = conditionsAt(cond, T);
  const moon = moonIllumination(T);

  // ----- the dial: 12-hour angles, arcs for the next 12 hours
  const hourOf = (x: number) => h + (x - T) / HOUR;
  const ang = (x: number) => ((((hourOf(x) % 12) + 12) % 12) * 30);
  const seg = (a: number, b: number, r: number) => {
    const s = Math.max(a, T);
    const e = Math.min(b, T + 12 * HOUR);
    return e > s ? arc(r, ang(s), ((e - s) / HOUR) * 30) : '';
  };
  const lowArc = windows.map((w) => seg(w.start, w.end, 152)).join(' ');
  const fishArc = fish.flatMap((d) => d.windows.map((w) => seg(w.start, w.end, 146))).join(' ');
  const dayArc = [0, 1]
    .map((k) => {
      const ds = k === 0 ? dayStart : startOfDay(addDays(dayStart + 12 * HOUR, 1, tz), tz);
      const s = sunTimes(ds + 12 * HOUR, loc.lat, loc.lon);
      if (s.polar === 'day') return seg(ds, ds + 24 * HOUR, 157);
      return s.sunrise && s.sunset ? seg(s.sunrise, s.sunset, 157) : '';
    })
    .join(' ');
  const hourA = (((h % 12) + 12) % 12) * 30;
  const minA = (h % 1) * 360;
  const lowMark = nextWin && nextWin.low.t - T <= 12 * HOUR ? ang(nextWin.low.t) : undefined;

  // Tide gauge: where the water is between the day's low and high.
  let lo = Infinity;
  let hi = -Infinity;
  for (let x = T - 13 * HOUR; x <= T + 13 * HOUR; x += HOUR / 2) {
    const v = levelAt(series.curve, x);
    if (v !== undefined && Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  }
  const frac = level !== undefined && hi > lo ? Math.max(0, Math.min(1, (level - lo) / (hi - lo))) : 0.5;
  const tideA = -120 + frac * 240;

  const windDir = c?.windDirection;
  const windName = windDir !== undefined ? COMPASS_WORDS[compass(windDir)] ?? compass(windDir) : undefined;

  // ----- words
  let headline = 'No low tide in the forecast';
  let sub = '';
  if (inWin) {
    headline = 'Low water now';
    sub = `Near its lowest until about ${t(inWin.end)}.${st.nextHigh ? ` High water at ${t(st.nextHigh.t)}.` : ''}`;
  } else if (nextWin) {
    headline = `Low water at ${t(nextWin.low.t)}`;
    const when = nextWin.low.t - T < 24 * HOUR ? `in ${durWords(nextWin.low.t - T)}` : fmtDay(nextWin.low.t, tz, { weekday: 'long' });
    sub = `${st.direction === 'rising' ? 'Rising' : 'Falling'}, ${when}. Near its lowest ${t(nextWin.start)} to ${t(nextWin.end)}.`;
  }
  const timeText = t(T);
  const dialLabel = `Clock showing ${timeText}. ${headline}. Tide ${fmtHeight(level, units)}${st.direction ? `, ${st.direction}` : ''}.${windName ? ` Wind from the ${windName}.` : ''} Moon ${Math.round(moon.fraction * 100)}% lit.`;

  // ----- the day's sun, moon and fishing
  const sun = sunTimes(dayStart + 12 * HOUR, loc.lat, loc.lon);
  const mt = moonTimes(dayStart, loc.lat, loc.lon);
  const moonNoon = moonIllumination(dayStart + 12 * HOUR);
  const fd = fish.find((d) => d.start >= dayStart - HOUR && d.start < dayStart + 12 * HOUR);
  const best = fd?.windows.length ? fd.windows.reduce((a, b) => (b.peak.score > a.peak.score ? b : a)) : undefined;

  const days = useMemo(() => {
    return Array.from({ length: DAYS }, (_, i) => {
      const ds = i === 0 ? today : startOfDay(addDays(today + 12 * HOUR, i, tz), tz);
      const s = sunTimes(ds + 12 * HOUR, loc.lat, loc.lon);
      const rise = s.sunrise ?? ds;
      const set = s.sunset ?? ds + 24 * HOUR;
      const w = windows.find((x) => x.end >= rise && x.start <= set && x.low.t >= ds - 6 * HOUR && x.low.t < ds + 30 * HOUR);
      return { i, wd: fmtDay(ds, tz, { weekday: 'short' }), dn: fmtDay(ds, tz, { day: 'numeric' }), long: fmtDay(ds, tz, { weekday: 'long', day: 'numeric', month: 'long' }), low: w ? fmtTime(w.low.t, tz, timeFormat) : '—' };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today, windows, tz, timeFormat, loc.lat, loc.lon]);

  const goFishing = () => { setView('fishing'); setTab('marine'); window.scrollTo({ top: 0 }); };

  return (
    <>
      <section className="watch-card" aria-labelledby="watch-title">
        <div className="watch-when">
          <span>{live ? 'Now' : `${fmtDay(dayStart, tz, { weekday: 'long', day: 'numeric', month: 'long' })}, ${timeText}`}</span>
          {!live && <button className="btn btn-outline-gold" onClick={() => { setDay(0); setHour(null); }}>Back to now</button>}
        </div>
        <svg className="watch" viewBox="0 0 330 330" role="img" aria-label={dialLabel}>
          <circle cx={C} cy={C} r={163} className="w-bezel" />
          <circle cx={C} cy={C} r={160} fill="none" className="w-bezel-line" />
          {dayArc && <path d={dayArc} className="w-day" />}
          {lowArc && <path d={lowArc} className="w-low" />}
          {fishArc && <path d={fishArc} className="w-fish" />}
          <circle cx={C} cy={C} r={142} className="w-face" />
          <circle cx={C} cy={C} r={138} className="w-face-line" />
          {Array.from({ length: 60 }, (_, i) => {
            const major = i % 5 === 0;
            const [x1, y1] = pt(C, C, 136, i * 6);
            const [x2, y2] = pt(C, C, major ? 127 : 132, i * 6);
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className="w-tick" strokeWidth={major ? 2.2 : 1} />;
          })}
          {Array.from({ length: 8 }, (_, i) => {
            const a = i * 45;
            const L = i % 4 === 0 ? 70 : i % 2 === 0 ? 52 : 34;
            const [tx, ty] = pt(C, C, L, a);
            const [lx, ly] = pt(C, C, 9, a - 45);
            const [rx, ry] = pt(C, C, 9, a + 45);
            return (
              <g key={i}>
                <path d={`M${C} ${C}L${lx.toFixed(1)} ${ly.toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}Z`} className="w-rose-a" />
                <path d={`M${C} ${C}L${rx.toFixed(1)} ${ry.toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}Z`} className="w-rose-b" />
              </g>
            );
          })}
          <text x={C} y={C - 75} textAnchor="middle" className="w-north">N</text>
          <text x={C} y={C + 88} textAnchor="middle" className="w-south">S</text>
          {windDir !== undefined && (
            <g transform={`rotate(${windDir.toFixed(0)} ${C} ${C})`}><path d={`M${C} ${C - 64}L${C + 6} ${C - 77}L${C - 6} ${C - 77}Z`} className="w-wind" /></g>
          )}
          {[1, 2, 4, 5, 6, 7, 8, 10, 11, 12].map((n) => {
            const [x, y] = pt(C, C, 110, n * 30);
            return <text key={n} x={x} y={y + 10} textAnchor="middle" className="w-num">{n}</text>;
          })}
          {/* Tide now, at 9 */}
          <circle cx={98} cy={C} r={30} className="w-sub" />
          {Array.from({ length: 6 }, (_, k) => {
            const a = -120 + k * 48;
            const [x1, y1] = pt(98, C, 27, a);
            const [x2, y2] = pt(98, C, 22, a);
            return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} className="w-tick" strokeWidth={1.2} />;
          })}
          <text x={82} y={C + 21} textAnchor="middle" className="w-sub-t">low</text>
          <text x={114} y={C + 21} textAnchor="middle" className="w-sub-t">high</text>
          <g transform={`rotate(${tideA.toFixed(1)} 98 ${C})`}><path d={`M98 ${C - 24}L100.2 ${C}L95.8 ${C}Z`} className="w-needle" /></g>
          <circle cx={98} cy={C} r={3} className="w-needle" />
          <text x={98} y={C + 44} textAnchor="middle" className="w-sub-l">Tide now</text>
          {/* Moon, at 3 */}
          <circle cx={232} cy={C} r={30} className="w-moon-bg" />
          <path d={moonLitPath(232, C, 17, moon.phase)} className="w-moon" />
          <text x={232} y={C + 44} textAnchor="middle" className="w-sub-l">Moon {Math.round(moon.fraction * 100)}%</text>
          {/* Hands */}
          <g transform={`rotate(${hourA.toFixed(1)} ${C} ${C})`}>
            <path d={`M${C - 2.6} ${C + 18}L${C - 2.6} ${C - 50}L${C + 2.6} ${C - 50}L${C + 2.6} ${C + 18}Z`} className="w-hand" />
            <circle cx={C} cy={C - 58} r={8.5} className="w-hand-ring" strokeWidth={3} />
            <path d={`M${C} ${C - 82}L${C + 3.5} ${C - 67}L${C - 3.5} ${C - 67}Z`} className="w-hand" />
          </g>
          <g transform={`rotate(${minA.toFixed(1)} ${C} ${C})`}>
            <path d={`M${C - 1.8} ${C + 22}L${C - 1.8} ${C - 82}L${C + 1.8} ${C - 82}L${C + 1.8} ${C + 22}Z`} className="w-hand" />
            <circle cx={C} cy={C - 90} r={6.5} className="w-hand-ring" strokeWidth={2.4} />
            <path d={`M${C} ${C - 122}L${C + 3} ${C - 97}L${C - 3} ${C - 97}Z`} className="w-hand" />
          </g>
          <circle cx={C} cy={C} r={6.5} className="w-pin" />
          {lowMark !== undefined && (
            <g transform={`rotate(${lowMark.toFixed(1)} ${C} ${C})`}><path d={`M${C} 12L${C + 6} 1L${C - 6} 1Z`} className="w-lowmark" /></g>
          )}
        </svg>
        <div className="watch-words">
          <h1 id="watch-title" className="watch-headline">{headline}</h1>
          {sub && <p>{sub}</p>}
        </div>
        <div className="watch-key">
          <span className="k-title">How to read the clock</span>
          <span><i className="bar low" />Low water, next 12 h</span>
          <span><i className="bar fish" />Fishing, next 12 h</span>
          <span><i className="bar day" />Daylight, next 12 h</span>
          <span><i className="tri" />Next low water</span>
          {windName && <span><i className="tri up" /><span>Wind from the {windName}</span></span>}
          <span><b className="n">N</b>North is up</span>
        </div>
        <div className="watch-now">
          <span>{timeText}</span>
          <span>{fmtHeight(level, units)}{st.direction ? `, ${st.direction}` : ''}</span>
        </div>
        <div className="bn-range">
          <label htmlFor="watch-hour" className="sr-only">Time of day</label>
          <input id="watch-hour" type="range" min={0} max={23.75} step={0.25} value={Math.min(23.75, Math.round(h * 4) / 4)} aria-valuetext={timeText} onChange={(e) => setHour(parseFloat(e.target.value))} />
          <div className="bn-scale" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>
        </div>
        <div className="bn-daygrid" role="group" aria-label="Day shown">
          {days.map((d) => (
            <button key={d.i} className="bn-daybtn" aria-pressed={d.i === day} aria-label={`${d.long}, low water in daylight ${d.low}`} onClick={() => { if (d.i === day) return; setDay(d.i); if (hour === null) setHour(Math.round(nowHour * 4) / 4); }}>
              <span className="wd">{d.wd}</span>
              <span className="dn">{d.dn}</span>
              <span className="lw num">{d.low}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="sky-card" aria-label="Sun and moon">
        <div className="sky-moon">
          <svg width="52" height="52" viewBox="0 0 52 52" role="img" aria-label={moonPhaseName(moonNoon.phase)}>
            <circle cx="26" cy="26" r="25" className="w-moon-disc" />
            <path d={moonLitPath(26, 26, 25, moonNoon.phase)} className="w-moon" />
          </svg>
          <span>{Math.round(moonNoon.fraction * 100)}% lit</span>
        </div>
        <dl className="sky-times">
          <div><dt>Sunrise</dt><dd>{sun.sunrise ? t(sun.sunrise) : '—'}</dd></div>
          <div><dt>Sunset</dt><dd>{sun.sunset ? t(sun.sunset) : '—'}</dd></div>
          <div><dt>Moonrise</dt><dd>{mt.rise ? t(mt.rise) : mt.alwaysUp ? 'Up all day' : 'None'}</dd></div>
          <div><dt>Moonset</dt><dd>{mt.set ? t(mt.set) : mt.alwaysDown ? 'Down all day' : 'None'}</dd></div>
        </dl>
      </section>

      <button className="fish-card" onClick={goFishing}>
        <span className="fish-icon" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12c3-4 7-5 11-4 2 .5 4 2 5 4-1 2-3 3.5-5 4-4 1-8 0-11-4z" /><path d="M3 12l-1.5-3M3 12l-1.5 3" /><circle cx="15.5" cy="11" r=".8" fill="currentColor" /></svg>
        </span>
        <span className="fish-text">
          <span className="k">Fishing periods</span>
          <span className="v">{fd?.windows.length ? fd.windows.map((w) => `${t(w.start)}–${t(w.end)}`).join(' and ') : 'No standout time this day'}</span>
          {best && <span className="s">{cap(best.reasons.slice(0, 2).join(', ').toLowerCase())}</span>}
        </span>
        {best && <span className={`chip ${fishChip(best.label)}`}>{best.label}</span>}
      </button>
    </>
  );
}
