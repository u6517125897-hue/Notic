import { useState } from 'react';
import type { CoastalLocation } from '../lib/types';
import { useNow, useTides } from '../state/hooks';
import { useStore } from '../state/store';
import { addDays, dayKey, dayKeyToStart, fmtDay, fmtDuration, fmtRelative, fmtTime, startOfDay, HOUR } from '../lib/time';
import { fmtHeight } from '../lib/format';
import { lowTideCycles, extremesInRange } from '../lib/tide/analysis';
import { TideChart, ChartLegend } from '../components/TideChart';
import { ErrorBlock, LoadingBlock, SafetyNote, SourceDetails } from '../components/DataNotice';
import { IconChevronLeft, IconChevronRight } from '../components/Icons';
import { moonIllumination, moonPhaseName, moonTimes, sunTimes } from '../lib/astro/astro';
import { MoonDisc } from './Marine';

export function Tides({ loc }: { loc: CoastalLocation }) {
  const tides = useTides(loc);
  const now = useNow(30_000);
  const { units, timeFormat } = useStore((s) => s.settings);
  const selected = useStore((s) => s.tidesDay);
  const setDay = useStore((s) => s.setTidesDay);
  const [showObserved, setShowObserved] = useState(true);
  const [showModel, setShowModel] = useState(false);
  const tz = loc.timezone;

  if (tides.error) return <div className="page"><ErrorBlock message={tides.error} onRetry={tides.refresh} /></div>;
  if (!tides.data) return <div className="page"><LoadingBlock height={60} /><LoadingBlock height={360} /></div>;
  const s = tides.data;

  const today = dayKey(now, tz);
  const day = selected ?? today;
  const dayStart = dayKeyToStart(day, tz);
  const dayEnd = addDays(dayStart, 1, tz);
  const days: string[] = [];
  for (let d = startOfDay(Math.max(s.start, now - 24 * HOUR), tz); d < s.end; d = addDays(d, 1, tz)) days.push(dayKey(d, tz));
  const idx = days.indexOf(day);
  const cycles = lowTideCycles(s);
  const lowestByDay = new Map<string, number>();
  for (const c of cycles) {
    const k = dayKey(c.low.t, tz);
    lowestByDay.set(k, Math.min(lowestByDay.get(k) ?? Infinity, c.low.h));
  }
  const events = extremesInRange(s, dayStart, dayEnd);
  const prevEvent = [...s.extremes].reverse().find((e) => e.t < dayStart);
  const t = (x: number) => fmtTime(x, tz, timeFormat);
  const sun = sunTimes(dayStart + 12 * HOUR, loc.lat, loc.lon);
  const moon = moonTimes(dayStart, loc.lat, loc.lon);
  const illum = moonIllumination(dayStart + 12 * HOUR);
  const upcoming = s.extremes.filter((e) => e.t > now - 3 * HOUR).slice(0, 12);

  return (
    <div className="page">
      <div className="section-head">
        <div>
          <h1 className="h-section">{fmtDay(dayStart, tz, { weekday: 'long', day: 'numeric', month: 'long' })}</h1>
          <p>Every high and low water for the day, in {loc.name} local time.</p>
        </div>
        <div className="toolbar">
          <button className="icon-btn" aria-label="Previous day" disabled={idx <= 0} onClick={() => setDay(days[idx - 1])}><IconChevronLeft /></button>
          <input
            className="input"
            type="date"
            aria-label="Choose a date"
            value={day}
            min={days[0]}
            max={days[days.length - 1]}
            onChange={(e) => e.target.value && setDay(e.target.value)}
          />
          <button className="icon-btn" aria-label="Next day" disabled={idx < 0 || idx >= days.length - 1} onClick={() => setDay(days[idx + 1])}><IconChevronRight /></button>
          {day !== today && <button className="btn" onClick={() => setDay(undefined)}>Today</button>}
        </div>
      </div>

      <div className="daystrip" role="group" aria-label="Forecast days">
        {days.map((k) => {
          const d0 = dayKeyToStart(k, tz);
          const low = lowestByDay.get(k);
          return (
            <button key={k} aria-pressed={k === day} onClick={() => setDay(k)}>
              <span className="d1">{k === today ? 'Today' : fmtDay(d0, tz, { weekday: 'short' })}</span>
              <span className="d2 num">{fmtDay(d0, tz, { day: 'numeric' })}</span>
              <span className="d3 num">{low !== undefined && Number.isFinite(low) ? fmtHeight(low, units, 1) : '—'}</span>
            </button>
          );
        })}
      </div>

      {(dayStart < s.start || dayStart >= s.end) && (
        <div className="notice info"><p>This date is outside the forecast period for {s.providerName}. Pick a date before {fmtDay(s.end, tz)}.</p></div>
      )}

      <section className="chart-panel" aria-label="Tide graph for the selected day">
        <div className="chart-head">
          <div className="toolbar">
            {s.observed && <label className="check"><input type="checkbox" checked={showObserved} onChange={(e) => setShowObserved(e.target.checked)} /> Observed level</label>}
            {s.modelTotal && <label className="check"><input type="checkbox" checked={showModel} onChange={(e) => setShowModel(e.target.checked)} /> Model incl. weather</label>}
          </div>
          <ChartLegend series={s} showObserved={showObserved} showModel={showModel} />
        </div>
        <TideChart
          series={s}
          from={dayStart}
          to={dayEnd}
          tz={tz}
          now={now}
          units={units}
          timeFormat={timeFormat}
          lat={loc.lat}
          lon={loc.lon}
          height={360}
          showObserved={showObserved}
          showModel={showModel}
          title={`Tide on ${day}`}
        />
      </section>

      <div className="two-col">
        <section aria-labelledby="day-table" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 id="day-table" className="h-sub">High and low water</h2>
          <div className="table-wrap">
            <table className="data">
              <thead><tr><th>Tide</th><th>Time</th><th className="r">Height</th><th className="r">Change</th><th className="r">Duration</th></tr></thead>
              <tbody>
                {events.length === 0 && <tr><td colSpan={5} className="dim">No data for this day.</td></tr>}
                {events.map((e) => {
                  const i = s.extremes.indexOf(e);
                  const p = i > 0 ? s.extremes[i - 1] : prevEvent;
                  return (
                    <tr key={e.t}>
                      <td className={e.type === 'low' ? 'gold' : 'muted'}>{e.type === 'low' ? 'Low' : 'High'}</td>
                      <td className="strong num">{t(e.t)}</td>
                      <td className="r num">{fmtHeight(e.h, units)}</td>
                      <td className="r num dim">{p ? `${e.h - p.h > 0 ? '+' : '−'}${fmtHeight(Math.abs(e.h - p.h), units)}` : '—'}</td>
                      <td className="r num dim">{p ? `${e.type === 'low' ? 'Falls' : 'Rises'} ${fmtDuration(e.t - p.t)}` : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="astro">
            <div>
              <span className="label">Sun</span>
              <span className="num">Rise {sun.sunrise ? t(sun.sunrise) : '—'} · Set {sun.sunset ? t(sun.sunset) : '—'}</span>
              <span className="small dim">{sun.sunrise && sun.sunset ? `${fmtDuration(sun.sunset - sun.sunrise)} of daylight` : sun.polar === 'day' ? 'Sun up all day' : 'Sun down all day'}</span>
            </div>
            <div style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <MoonDisc phase={illum.phase} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span className="label">{moonPhaseName(illum.phase)} · {Math.round(illum.fraction * 100)}%</span>
                <span className="num small">Rise {moon.rise ? t(moon.rise) : '—'} · Set {moon.set ? t(moon.set) : '—'}</span>
                <span className="small dim">{Math.min(illum.phase, Math.abs(illum.phase - 0.5), 1 - illum.phase) < 0.08 ? 'Near new or full moon: larger (spring) tides' : 'Near a quarter moon: smaller (neap) tides'}</span>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="timeline" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 id="timeline" className="h-sub">Tidal events from now</h2>
          <div className="timeline">
            {upcoming.map((e) => (
              <div key={e.t} className={`tl-item ${e.type === 'low' ? 'is-low' : 'is-high'} ${e.t < now ? 'is-past' : ''}`}>
                <span className="tl-type">{e.type === 'low' ? 'Low' : 'High'} · {fmtDay(e.t, tz, { weekday: 'short' })}</span>
                <span className="tl-time num">{t(e.t)}</span>
                <span className="tl-h num">{fmtHeight(e.h, units)} · {fmtRelative(e.t, now)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <SourceDetails series={s} tz={tz} />
      <SafetyNote compact />
    </div>
  );
}
