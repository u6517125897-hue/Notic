import type { CoastalLocation } from '../lib/types';
import type { Units } from '../lib/format';
import { fmtHeight } from '../lib/format';
import { fmtDay, fmtTime, HOUR, startOfDay, type TimeFormat } from '../lib/time';
import { moonIllumination, moonPhaseName, moonTimes, sunTimes } from '../lib/astro/astro';
import { solunarDay } from '../lib/astro/solunar';
import { moonLitPath } from './Watch';
import { Term } from './Glossary';

/** First time after t when the moon reaches the phase (0 new, 0.5 full), to within 3 hours. */
function nextPhase(t: number, target: 0 | 0.5): number | undefined {
  const step = 3 * HOUR;
  let prev = moonIllumination(t).phase;
  for (let x = t + step; x < t + 31 * 24 * HOUR; x += step) {
    const p = moonIllumination(x).phase;
    const crossed = target === 0 ? p < prev : prev < 0.5 && p >= 0.5;
    if (crossed) return x;
    prev = p;
  }
  return undefined;
}

/** The moon tonight, and when the sun and moon rise and set. */
export function MoonCard({ loc, now, timeFormat }: { loc: CoastalLocation; now: number; timeFormat: TimeFormat }) {
  const tz = loc.timezone;
  const d0 = startOfDay(now, tz);
  const t = (x: number) => fmtTime(x, tz, timeFormat);
  const m = moonIllumination(now);
  const sun = sunTimes(d0 + 12 * HOUR, loc.lat, loc.lon);
  const mt = moonTimes(d0, loc.lat, loc.lon);
  const full = nextPhase(now, 0.5);
  const fresh = nextPhase(now, 0);
  const next = full && (!fresh || full < fresh) ? { name: 'Full moon', t: full } : fresh ? { name: 'New moon', t: fresh } : undefined;
  const sol = solunarDay(d0, loc.lat, loc.lon);
  const pct = (x: number) => `${Math.max(0, Math.min(100, ((x - d0) / (24 * HOUR)) * 100)).toFixed(2)}%`;
  return (
    <section className="moon-card" aria-labelledby="moon-card-h">
      <div className="mc-top">
        <svg width="92" height="92" viewBox="0 0 92 92" role="img" aria-label={`${moonPhaseName(m.phase)}, ${Math.round(m.fraction * 100)}% lit`}>
          <circle cx="46" cy="46" r="44" className="w-moon-disc" />
          <path d={moonLitPath(46, 46, 44, m.phase)} className="w-moon" />
        </svg>
        <div className="mc-words">
          <h2 id="moon-card-h">{moonPhaseName(m.phase)}</h2>
          <span>{Math.round(m.fraction * 100)}% of the moon is lit</span>
          {next && <span className="mc-next">{next.name} on {fmtDay(next.t, tz, { weekday: 'long', day: 'numeric', month: 'long' })}</span>}
        </div>
      </div>
      <dl className="mc-times">
        <div><dt>Sunrise</dt><dd>{sun.sunrise ? t(sun.sunrise) : '—'}</dd></div>
        <div><dt>Sunset</dt><dd>{sun.sunset ? t(sun.sunset) : '—'}</dd></div>
        <div><dt><Term id="moonrise">Moonrise</Term></dt><dd>{mt.rise ? t(mt.rise) : mt.alwaysUp ? 'Up all day' : 'None'}</dd></div>
        <div><dt><Term id="moonrise">Moonset</Term></dt><dd>{mt.set ? t(mt.set) : mt.alwaysDown ? 'Down all day' : 'None'}</dd></div>
      </dl>
      <div className="mc-periods">
        <span className="k">Today’s <Term id="solunar">solunar periods</Term></span>
        <div className="solunar-bar" aria-hidden="true">
          {sol.periods.map((p) => (
            <span key={p.peak} className={`p ${p.kind}`} style={{ left: pct(p.start), width: `calc(${pct(p.end)} - ${pct(p.start)})` }} />
          ))}
          {now >= d0 && now < d0 + 24 * HOUR && <span className="nowm" style={{ left: pct(now) }} />}
        </div>
        <div className="ticks" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>
        <ul className="mc-list">
          {sol.periods.map((p) => (
            <li key={p.peak}><i className={p.kind} />{t(p.start)}–{t(p.end)} <span>{p.cause}{p.kind === 'major' ? ', major period' : ', minor period'}</span></li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const bandOf = (s: number) => (s < 8 ? 0 : s < 12 ? 1 : 2);
const BANDS = [
  { name: 'Wind chop', range: 'under 8 s', note: 'messy, close together' },
  { name: 'Medium swell', range: '8 to 11 s', note: 'regular, rideable' },
  { name: 'Groundswell', range: '12 s and more', note: 'long gaps, more power' },
];

/** How long between two waves, drawn as a wave train with the gap marked. */
export function WaveTrain({ period }: { period: number }) {
  const W = 340;
  const lam = Math.max(46, Math.min(150, period * 11));
  const pts: string[] = [];
  for (let x = 0; x <= W; x += 2) pts.push(`${x} ${(46 - 16 * Math.cos(((x - 40) / lam) * 2 * Math.PI)).toFixed(1)}`);
  const line = `M${pts.join(' L')}`;
  const per = Math.round(period);
  const perMin = Math.round(60 / period);
  const b = bandOf(period);
  return (
    <section className="vis-card" aria-labelledby="wt-h">
      <div className="vis-head"><h2 id="wt-h">Time between waves</h2><span>{per} seconds</span></div>
      <svg viewBox={`0 0 ${W} 92`} width="100%" role="img" aria-label={`A new wave arrives about every ${per} seconds, roughly ${perMin} a minute.`}>
        <path d={`${line} L${W} 92 L0 92Z`} className="wt-water" />
        <path d={line} className="wt-line" />
        <line x1={40} x2={40 + lam} y1={14} y2={14} className="wt-gap" />
        <line x1={40} x2={40} y1={9} y2={30} className="wt-gap" />
        <line x1={40 + lam} x2={40 + lam} y1={9} y2={30} className="wt-gap" />
        <text x={40 + lam / 2} y={10} textAnchor="middle" className="wt-t">{per} s</text>
      </svg>
      <p>A new wave arrives about every {per} seconds, roughly {perMin} a minute. {b === 0 ? 'That is wind chop: short, messy waves.' : b === 1 ? 'That is a medium swell: regular waves you can ride.' : 'That is groundswell: long gaps, more power in each wave.'}</p>
      <div className="wt-scale" role="list">
        {BANDS.map((x, i) => (
          <div key={x.name} role="listitem" className={i === b ? 'is-on' : ''}>
            <i />
            <b>{i === 2 ? <Term id="groundswell">{x.name}</Term> : x.name}</b>
            <span>{x.range}, {x.note}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

/** The wave height next to a person 1.80 m tall. */
export function WaveSize({ height, units }: { height: number; units: Units }) {
  const k = 42; // px per metre
  const base = 150;
  const hpx = Math.min(130, height * k);
  const crest = base - hpx;
  const words = height < 0.5 ? 'about knee high' : height < 0.9 ? 'about waist high' : height < 1.3 ? 'about chest high' : height < 1.7 ? 'about shoulder high' : height < 2.1 ? 'about head high' : height < 3 ? 'well overhead' : 'more than double overhead';
  const px = 250;
  const top = base - 1.8 * k;
  return (
    <section className="vis-card" aria-labelledby="ws-h">
      <div className="vis-head"><h2 id="ws-h">Wave size</h2><span>{words.charAt(0).toUpperCase() + words.slice(1)}</span></div>
      <svg viewBox="0 0 340 160" width="100%" role="img" aria-label={`Waves of ${fmtHeight(height, units, 1)}, ${words} on an adult.`}>
        <path d={`M0 ${base} C60 ${base} 90 ${crest + 10} 150 ${crest} C185 ${crest - 4} 200 ${crest + 22} 186 ${crest + 30} C214 ${crest + 18} 220 ${base - 6} 240 ${base} Z`} className="ws-wave" />
        <path d={`M150 ${crest} C185 ${crest - 4} 200 ${crest + 22} 186 ${crest + 30}`} className="ws-lip" />
        <line x1={0} x2={340} y1={base} y2={base} className="ws-ground" />
        <line x1={150} x2={150} y1={crest} y2={base} className="ws-mark" />
        <text x={146} y={crest - 6} textAnchor="end" className="wt-t">{fmtHeight(height, units, 1)}</text>
        <g className="ws-person">
          <circle cx={px} cy={top + 7} r={6.5} />
          <path d={`M${px} ${top + 14} L${px} ${base - 33} M${px - 13} ${top + 34} L${px} ${top + 22} L${px + 13} ${top + 34} M${px} ${base - 33} L${px - 9} ${base} M${px} ${base - 33} L${px + 9} ${base}`} />
        </g>
        <text x={px + 22} y={top + 10} className="ws-t">1.80 m</text>
      </svg>
      <p>Waves of {fmtHeight(height, units, 1)} are {words} on an adult standing on the beach.</p>
    </section>
  );
}
