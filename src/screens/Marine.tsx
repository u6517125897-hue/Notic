import { useState } from 'react';
import type { Conditions, CoastalLocation, HourlyConditions } from '../lib/types';
import { useConditions, useNow, useTides, type Async } from '../state/hooks';
import { useStore, type MarineView } from '../state/store';
import { MarineCharts } from './MarineCharts';
import { MarineFishing, MarineSurf } from './MarineActivities';
import { Term } from '../components/Glossary';
import { addDays, dayKey, dayKeyToStart, fmtDay, fmtDuration, fmtTime, startOfDay, HOUR } from '../lib/time';
import { beaufort, compass, fmtHeight, fmtTemp } from '../lib/format';
import { weatherLabel } from '../lib/providers/openmeteo-conditions';
import { moonIllumination, moonPhaseName, moonTimes, sunTimes } from '../lib/astro/astro';
import { solunarDay } from '../lib/astro/solunar';
import { ErrorBlock, LoadingBlock } from '../components/DataNotice';
import { IconWindArrow } from '../components/Icons';

export function MoonDisc({ phase, size = 44 }: { phase: number; size?: number }) {
  // Lit fraction drawn with two arcs; phase 0 = new, 0.5 = full.
  const r = size / 2 - 1;
  const c = size / 2;
  const k = Math.cos(phase * 2 * Math.PI); // 1 new, -1 full
  const waxing = phase < 0.5;
  const rx = Math.abs(k) * r;
  const lit = `M${c},${c - r} A${r},${r} 0 0 ${waxing ? 1 : 0} ${c},${c + r} A${rx},${r} 0 0 ${k > 0 === waxing ? 0 : 1} ${c},${c - r}Z`;
  return (
    <svg className="moon-disc" width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={moonPhaseName(phase)}>
      <circle cx={c} cy={c} r={r} fill="#0A231C" stroke="rgba(175,194,185,0.35)" />
      <path d={lit} fill="#F3F0E6" opacity="0.9" />
    </svg>
  );
}

function Strip({ hours, now, tz, render, label }: { hours: HourlyConditions[]; now: number; tz: string; render(h: HourlyConditions): JSX.Element; label: string }) {
  const { timeFormat } = useStore((s) => s.settings);
  return (
    <div className="hourly" role="table" aria-label={label}>
      {hours.map((h) => (
        <div key={h.t} className={`hour ${now >= h.t && now < h.t + HOUR ? 'is-now' : ''}`} role="row">
          <span className="t" role="cell">{fmtTime(h.t, tz, timeFormat)}</span>
          {render(h)}
        </div>
      ))}
    </div>
  );
}

function Bar({ v, max, color = 'var(--turquoise)' }: { v?: number; max: number; color?: string }) {
  const hgt = v === undefined ? 0 : Math.max(2, (v / max) * 44);
  return <div style={{ height: 46, display: 'flex', alignItems: 'flex-end' }} aria-hidden="true"><div className="bar-col" style={{ height: hgt, background: color }} /></div>;
}

const VIEWS: { id: MarineView; label: string }[] = [
  { id: 'forecast', label: 'Forecast' },
  { id: 'charts', label: 'Charts' },
  { id: 'surf', label: 'Surf' },
  { id: 'fishing', label: 'Fishing' },
];

const INTRO: Record<MarineView, string> = {
  forecast: 'Hourly wind, waves and weather from Open-Meteo forecast models, plus sun, moon and solunar periods computed for this coast.',
  charts: 'Trends for tides, wind, waves and weather side by side, to compare days and spot what is coming.',
  surf: 'When the waves suit your level, rated hour by hour from wave size, swell period and wind direction.',
  fishing: 'The best times to fish each day, from tides, light, the moon and the weather.',
};

export function Marine({ loc }: { loc: CoastalLocation }) {
  const cond = useConditions(loc);
  const tides = useTides(loc);
  const now = useNow(60_000);
  const view = useStore((s) => s.marineView);
  const setView = useStore((s) => s.setMarineView);
  return (
    <div className="page">
      <div className="section-head">
        <div>
          <h1 className="h-section">Marine</h1>
          <p>{INTRO[view]}</p>
        </div>
      </div>
      <div className="seg seg-views" role="tablist" aria-label="Marine views">
        {VIEWS.map((v) => (
          <button key={v.id} role="tab" aria-selected={view === v.id} aria-pressed={view === v.id} onClick={() => setView(v.id)}>{v.label}</button>
        ))}
      </div>
      {view === 'forecast' && <MarineForecast loc={loc} cond={cond} now={now} />}
      {view === 'charts' && <MarineCharts loc={loc} series={tides.data} cond={cond} now={now} />}
      {view === 'surf' && <MarineSurf loc={loc} series={tides.data} cond={cond} now={now} />}
      {view === 'fishing' && <MarineFishing loc={loc} series={tides.data} cond={cond} now={now} />}
    </div>
  );
}

function MarineForecast({ loc, cond, now }: { loc: CoastalLocation; cond: Async<Conditions>; now: number }) {
  const { units, timeFormat } = useStore((s) => s.settings);
  const tz = loc.timezone;
  const [day, setDay] = useState(() => dayKey(Date.now(), tz));
  if (cond.error) return <ErrorBlock message={cond.error} onRetry={cond.refresh} />;
  if (!cond.data) return <><LoadingBlock height={60} /><LoadingBlock height={300} /></>;
  const c = cond.data;
  const days: string[] = [];
  for (let d = startOfDay(now, tz); d <= Math.max(c.weatherEnd, c.marineEnd); d = addDays(d, 1, tz)) days.push(dayKey(d, tz));
  const d0 = dayKeyToStart(day, tz);
  const d1 = addDays(d0, 1, tz);
  const hours = c.hourly.filter((h) => h.t >= d0 && h.t < d1);
  const maxWind = Math.max(30, ...hours.map((h) => h.windGusts ?? h.windSpeed ?? 0));
  const maxWave = Math.max(1, ...hours.map((h) => h.waveHeight ?? 0));
  const maxRain = Math.max(2, ...hours.map((h) => h.precipitation ?? 0));
  const sun = sunTimes(d0 + 12 * HOUR, loc.lat, loc.lon);
  const moon = moonTimes(d0, loc.lat, loc.lon);
  const illum = moonIllumination(d0 + 12 * HOUR);
  const sol = solunarDay(d0, loc.lat, loc.lon);
  const t = (x: number) => fmtTime(x, tz, timeFormat);
  const span = d1 - d0;
  const pct = (x: number) => `${Math.max(0, Math.min(100, ((x - d0) / span) * 100))}%`;
  const marineDay = hours.some((h) => h.waveHeight !== undefined);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {c.weatherError && <div className="notice error"><p>Weather and wind are unavailable right now ({c.weatherError}). Waves are shown from the marine model.</p></div>}
      <div className="daystrip" role="group" aria-label="Forecast day">
        {days.map((k) => {
          const s = dayKeyToStart(k, tz);
          return (
            <button key={k} aria-pressed={k === day} onClick={() => setDay(k)}>
              <span className="d1">{k === dayKey(now, tz) ? 'Today' : fmtDay(s, tz, { weekday: 'short' })}</span>
              <span className="d2 num">{fmtDay(s, tz, { day: 'numeric' })}</span>
            </button>
          );
        })}
      </div>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }} aria-labelledby="wind-h">
        <h2 id="wind-h" className="h-sub">Wind <span className="dim small" style={{ fontWeight: 400 }}>· speed, gusts and direction (arrow shows where it blows to)</span></h2>
        <Strip hours={hours} now={now} tz={tz} label="Hourly wind" render={(h) => (
          <>
            <Bar v={h.windSpeed} max={maxWind} />
            <IconWindArrow className="arrow" deg={h.windDirection ?? 0} />
            <span className="big num">{h.windSpeed !== undefined ? Math.round(units === 'imperial' ? h.windSpeed / 1.852 : h.windSpeed) : '—'}</span>
            <span className="g num">G {h.windGusts !== undefined ? Math.round(units === 'imperial' ? h.windGusts / 1.852 : h.windGusts) : '—'}</span>
            <span className="g">{compass(h.windDirection)}</span>
          </>
        )} />
        <span className="small dim">{units === 'imperial' ? 'knots' : 'km/h'} · Beaufort now {beaufort(hours.find((h) => now >= h.t && now < h.t + HOUR)?.windSpeed) ?? '—'}</span>
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }} aria-labelledby="wave-h">
        <h2 id="wave-h" className="h-sub">Waves and swell</h2>
        {!marineDay ? (
          <div className="notice info"><p>{c.marineAvailable ? 'The wave model does not reach this day yet.' : 'The wave model has no data at this point. It covers open water; try a point slightly offshore.'}</p></div>
        ) : (
          <Strip hours={hours} now={now} tz={tz} label="Hourly waves" render={(h) => (
            <>
              <Bar v={h.waveHeight} max={maxWave} color="var(--silver)" />
              <IconWindArrow className="arrow" deg={h.waveDirection ?? 0} />
              <span className="big num">{h.waveHeight !== undefined ? fmtHeight(h.waveHeight, units, 1).replace(/ (m|ft)$/, '') : '—'}</span>
              <span className="g num">{h.wavePeriod !== undefined ? `${Math.round(h.wavePeriod)} s` : '—'}</span>
              <span className="g num">Sw {h.swellHeight !== undefined ? h.swellHeight.toFixed(1) : '—'}</span>
            </>
          )} />
        )}
        {marineDay && <span className="small dim">Significant wave height in {units === 'imperial' ? 'ft' : 'm'}, peak period, swell height. Sea temperature {fmtTemp(hours.find((h) => h.seaTemperature !== undefined)?.seaTemperature, units)}.</span>}
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }} aria-labelledby="wx-h">
        <h2 id="wx-h" className="h-sub">Weather</h2>
        <Strip hours={hours} now={now} tz={tz} label="Hourly weather" render={(h) => (
          <>
            <Bar v={h.precipitation} max={maxRain} color="rgba(142,217,207,0.6)" />
            <span className="big num">{fmtTemp(h.temperature, units)}</span>
            <span className="g num">{h.precipitation ? `${h.precipitation.toFixed(1)} mm` : h.precipitationProbability !== undefined ? `${h.precipitationProbability}%` : '—'}</span>
            <span className="g num">{h.cloudCover !== undefined ? `${Math.round(h.cloudCover)}% cl` : '—'}</span>
            <span className="g num">{h.pressure !== undefined ? Math.round(h.pressure) : '—'}</span>
          </>
        )} />
        <span className="small dim">Temperature, rain (mm, or chance when dry), cloud cover, pressure (hPa). {weatherLabel(hours[12]?.weatherCode)} around midday.</span>
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }} aria-labelledby="astro-h">
        <h2 id="astro-h" className="h-sub">Sun and moon</h2>
        <div className="astro">
          <div>
            <span className="label">Sunrise and sunset</span>
            <span className="num" style={{ fontSize: 20 }}>{sun.sunrise ? t(sun.sunrise) : '—'} – {sun.sunset ? t(sun.sunset) : '—'}</span>
            <span className="small dim">{sun.sunrise && sun.sunset ? `${fmtDuration(sun.sunset - sun.sunrise)} of daylight` : sun.polar === 'day' ? 'Midnight sun' : 'Polar night'}{sun.dawn && sun.dusk ? `, civil twilight ${t(sun.dawn)} – ${t(sun.dusk)}` : ''}</span>
          </div>
          <div>
            <span className="label">Moonrise and moonset</span>
            <span className="num" style={{ fontSize: 20 }}>{moon.rise ? t(moon.rise) : '—'} – {moon.set ? t(moon.set) : '—'}</span>
            <span className="small dim">{moon.alwaysUp ? 'Moon up all day' : moon.alwaysDown ? 'Moon down all day' : 'Times may fall on the previous or next day'}</span>
          </div>
          <div style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <MoonDisc phase={illum.phase} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span className="label"><Term id="moon-phase">Moon phase</Term></span>
              <span style={{ fontSize: 18 }}>{moonPhaseName(illum.phase)}</span>
              <span className="small dim">{Math.round(illum.fraction * 100)}% illuminated</span>
            </div>
          </div>
        </div>
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }} aria-labelledby="sol-h">
        <div className="section-head">
          <h2 id="sol-h" className="h-sub"><Term id="solunar">Solunar periods</Term></h2>
          <span className="badge">Activity index: {sol.ratingLabel}</span>
        </div>
        <div className="solunar-bar" aria-hidden="true">
          {sol.periods.map((p) => (
            <div key={p.peak} className={`p ${p.kind}`} style={{ left: pct(p.start), width: `calc(${pct(p.end)} - ${pct(p.start)})` }} />
          ))}
          {now >= d0 && now < d1 && <div className="nowm" style={{ left: pct(now) }} />}
        </div>
        <div className="ticks" aria-hidden="true">{[0, 6, 12, 18, 24].map((h) => <span key={h}>{String(h).padStart(2, '0')}:00</span>)}</div>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Period</th><th>From</th><th>Peak</th><th>Until</th><th>Cause</th></tr></thead>
            <tbody>
              {sol.periods.map((p) => (
                <tr key={p.peak}>
                  <td className={p.kind === 'major' ? 'gold' : 'turq'}>{p.kind === 'major' ? 'Major' : 'Minor'}</td>
                  <td className="num">{t(p.start)}</td><td className="num strong">{t(p.peak)}</td><td className="num">{t(p.end)}</td><td className="dim">{p.cause}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small dim" style={{ margin: 0 }}>Solunar theory (J. A. Knight) predicts more fish and wildlife activity around lunar transits (major) and moonrise or moonset (minor), especially near new and full moon. It is folklore with mixed evidence, so treat it as a guide, not a forecast.</p>
      </section>

      <p className="small dim" style={{ margin: 0 }}>Weather: Open-Meteo (CC BY 4.0) from national weather service models. Waves: Open-Meteo Marine. Sun and moon computed on this device.</p>
    </div>
  );
}
