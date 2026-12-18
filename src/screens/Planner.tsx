import { useMemo, useState } from 'react';
import type { CoastalLocation, TideSeries } from '../lib/types';
import { useConditions, useNow, useTides } from '../state/hooks';
import { uid, useStore } from '../state/store';
import { lowTideCycles, type LowTideCycle } from '../lib/tide/analysis';
import { coastalWindows, type CoastalWindow } from '../lib/planner/windows';
import { addDays, dayKey, dayKeyToStart, fmtDay, fmtDuration, fmtTime, startOfDay, HOUR, DAY } from '../lib/time';
import { compass, fmtHeight, fmtSpeed, fmtTemp } from '../lib/format';
import { sunTimes } from '../lib/astro/astro';
import { weatherLabel } from '../lib/providers/openmeteo-conditions';
import { buildIcs, exportCalendar } from '../lib/notify/ics';
import { TideChart } from '../components/TideChart';
import { ErrorBlock, LoadingBlock, SafetyNote } from '../components/DataNotice';
import { IconAlert, IconBell, IconCalendar } from '../components/Icons';
import { requestPermission } from '../lib/notify/scheduler';
import { Outlook } from '../components/Outlook';

type View = 'calendar' | 'list';

function isDaylight(t: number, loc: CoastalLocation) {
  const s = sunTimes(startOfDay(t, loc.timezone) + 12 * HOUR, loc.lat, loc.lon);
  if (s.polar) return s.polar === 'day';
  return s.sunrise !== undefined && s.sunset !== undefined && t >= s.sunrise && t <= s.sunset;
}

export function Planner({ loc }: { loc: CoastalLocation }) {
  const tides = useTides(loc);
  const cond = useConditions(loc);
  const now = useNow(60_000);
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const [view, setView] = useState<View>('calendar');
  const [compare, setCompare] = useState<number[]>([]);
  const tz = loc.timezone;
  const horizon = settings.plannerHorizon;

  if (tides.error) return <div className="page"><ErrorBlock message={tides.error} onRetry={tides.refresh} /></div>;
  if (!tides.data) return <div className="page"><LoadingBlock height={80} /><LoadingBlock height={420} /></div>;
  const s = tides.data;
  const until = Math.min(s.end, now + horizon * DAY);
  const cycles = lowTideCycles(s).filter((c) => c.low.t > now - HOUR && c.low.t <= until);
  const shortBy = now + horizon * DAY - s.end;

  const toggleCompare = (t: number) => setCompare((c) => (c.includes(t) ? c.filter((x) => x !== t) : [...c, t].slice(-4)));

  return (
    <div className="page">
      <Outlook loc={loc} series={s} conditions={cond} now={now} />

      <div className="section-head">
        <div>
          <h2 className="h-section">Low tide planner</h2>
          <p>When the sea goes out over the coming weeks, how low it gets, and how long it stays out. Ratings compare each low with every other low in the period.</p>
        </div>
        <div className="toolbar">
          <div className="seg" role="group" aria-label="Planning horizon">
            {([7, 14, 30] as const).map((h) => (
              <button key={h} aria-pressed={horizon === h} onClick={() => setSettings({ plannerHorizon: h })}>{h} days</button>
            ))}
          </div>
          <div className="seg" role="group" aria-label="View">
            <button aria-pressed={view === 'calendar'} onClick={() => setView('calendar')}>Calendar</button>
            <button aria-pressed={view === 'list'} onClick={() => setView('list')}>List</button>
          </div>
        </div>
      </div>

      {shortBy > DAY && (
        <div className="notice info">
          <p>{s.providerName} covers until {fmtDay(s.end, tz, { weekday: 'long', day: 'numeric', month: 'long' })}. Days after that are left blank instead of guessed.</p>
        </div>
      )}

      {view === 'calendar' ? (
        <LowCalendar loc={loc} cycles={cycles} now={now} until={now + horizon * DAY} seriesEnd={s.end} selected={compare} onPick={toggleCompare} />
      ) : (
        <LowList loc={loc} cycles={cycles} selected={compare} onPick={toggleCompare} />
      )}
      <p className="small dim" style={{ margin: '-14px 0 0' }}>Select up to four low tides to compare them side by side. Lows after dark are dimmed.</p>

      {compare.length > 0 && <Comparison loc={loc} series={s} lows={compare} onRemove={toggleCompare} />}

      <BestWindows loc={loc} series={s} now={now} until={until} conditions={cond.data} />
      <SafetyNote />
    </div>
  );
}

function LowCalendar({ loc, cycles, now, until, seriesEnd, selected, onPick }: { loc: CoastalLocation; cycles: LowTideCycle[]; now: number; until: number; seriesEnd: number; selected: number[]; onPick(t: number): void }) {
  const tz = loc.timezone;
  const { units, timeFormat } = useStore((s) => s.settings);
  const first = startOfDay(now, tz);
  const weekday = new Date(`${dayKey(first, tz)}T12:00:00Z`).getUTCDay();
  const lead = (weekday + 6) % 7; // Monday-first grid
  const days: (string | null)[] = Array(lead).fill(null);
  for (let d = first; d < until; d = addDays(d, 1, tz)) days.push(dayKey(d, tz));
  while (days.length % 7) days.push(null);
  const byDay = new Map<string, LowTideCycle[]>();
  for (const c of cycles) {
    const k = dayKey(c.low.t, tz);
    byDay.set(k, [...(byDay.get(k) ?? []), c]);
  }
  const best = (list: LowTideCycle[]) => list.reduce((a, b) => (b.low.h < a.low.h ? b : a));
  return (
    <div className="cal" role="grid" aria-label="Low tides by day">
      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="cal-h" role="columnheader">{d}</div>)}
      {days.map((k, i) => {
        if (!k) return <div key={`e${i}`} className="cal-cell is-empty" aria-hidden="true" />;
        const d0 = dayKeyToStart(k, tz);
        const list = byDay.get(k) ?? [];
        const top = list.length ? best(list) : undefined;
        const outOfData = d0 > seriesEnd;
        const isSel = list.some((c) => selected.includes(c.low.t));
        return (
          <button
            key={k}
            className={`cal-cell ${k === dayKey(now, tz) ? 'is-today' : ''} ${isSel ? 'is-selected' : ''} ${outOfData ? 'is-out' : ''}`}
            onClick={() => top && onPick(top.low.t)}
            disabled={!top}
            aria-pressed={isSel}
            aria-label={`${fmtDay(d0, tz, { weekday: 'long', day: 'numeric', month: 'long' })}: ${list.map((c) => `low ${fmtTime(c.low.t, tz, timeFormat)} ${fmtHeight(c.low.h, units)} ${c.rating}`).join(', ') || 'no forecast'}`}
          >
            <span className="cal-date">{fmtDay(d0, tz, { day: 'numeric', month: 'short' })}</span>
            {list.map((c) => (
              <span key={c.low.t} className={`cal-low num ${isDaylight(c.low.t, loc) ? '' : 'is-night'}`}>
                <span>{fmtTime(c.low.t, tz, timeFormat)}</span>
                <span className="h">{fmtHeight(c.low.h, units, 1)}</span>
              </span>
            ))}
            {outOfData && <span className="cal-na">Beyond forecast</span>}
            {top && <span className={`cal-mark ${top.rating}`} title={`${top.rating} low`} />}
          </button>
        );
      })}
    </div>
  );
}

function LowList({ loc, cycles, selected, onPick }: { loc: CoastalLocation; cycles: LowTideCycle[]; selected: number[]; onPick(t: number): void }) {
  const tz = loc.timezone;
  const { units, timeFormat } = useStore((s) => s.settings);
  const t = (x: number) => fmtTime(x, tz, timeFormat);
  return (
    <div className="table-wrap">
      <table className="data">
        <thead>
          <tr>
            <th><span className="sr-only">Compare</span></th><th>Date</th><th>Low tide</th><th className="r">Height</th><th>Rating</th>
            <th>Previous high</th><th>Next high</th><th className="r">Falls for</th><th className="r">Rises for</th><th>Stays low until</th>
          </tr>
        </thead>
        <tbody>
          {cycles.map((c) => {
            const night = !isDaylight(c.low.t, loc);
            return (
              <tr key={c.low.t} className={`${selected.includes(c.low.t) ? 'is-selected' : ''} ${night ? 'is-night' : ''}`}>
                <td><input type="checkbox" className="check" aria-label={`Compare ${fmtDay(c.low.t, tz)} ${t(c.low.t)}`} checked={selected.includes(c.low.t)} onChange={() => onPick(c.low.t)} style={{ accentColor: 'var(--gold)' }} /></td>
                <td>{fmtDay(c.low.t, tz, { weekday: 'short', day: 'numeric', month: 'short' })}{night && <span className="dim small"> · night</span>}</td>
                <td className="strong num gold">{t(c.low.t)}</td>
                <td className="r num">{fmtHeight(c.low.h, units)}</td>
                <td><span className={`badge rate-${c.rating}`}>{c.rating}</span></td>
                <td className="num">{c.prevHigh ? `${t(c.prevHigh.t)} · ${fmtHeight(c.prevHigh.h, units, 1)}` : '—'}</td>
                <td className="num">{c.nextHigh ? `${t(c.nextHigh.t)} · ${fmtHeight(c.nextHigh.h, units, 1)}` : '—'}</td>
                <td className="r num">{c.fallingMs ? fmtDuration(c.fallingMs) : '—'}</td>
                <td className="r num">{c.risingMs ? fmtDuration(c.risingMs) : '—'}</td>
                <td className="num">{c.lowBandAfterMs !== undefined ? t(c.low.t + c.lowBandAfterMs) : '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Comparison({ loc, series, lows, onRemove }: { loc: CoastalLocation; series: TideSeries; lows: number[]; onRemove(t: number): void }) {
  const tz = loc.timezone;
  const { units, timeFormat } = useStore((s) => s.settings);
  const cycles = lowTideCycles(series).filter((c) => lows.includes(c.low.t)).sort((a, b) => a.low.t - b.low.t);
  const t = (x: number) => fmtTime(x, tz, timeFormat);
  return (
    <section aria-labelledby="cmp-title" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 id="cmp-title" className="h-sub">Comparing {cycles.length} low tides</h2>
      <div className="compare-grid" style={{ gridTemplateColumns: `140px repeat(${cycles.length}, minmax(180px, 1fr))` }}>
        <div className="rh" />
        {cycles.map((c) => (
          <div key={c.low.t} className="ch" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span>{fmtDay(c.low.t, tz, { weekday: 'long', day: 'numeric', month: 'short' })}</span>
            <button className="btn btn-quiet" style={{ height: 24, padding: '0 4px' }} onClick={() => onRemove(c.low.t)} aria-label="Remove from comparison">×</button>
          </div>
        ))}
        <div className="rh">Curve, ±6 h</div>
        {cycles.map((c) => (
          <div key={c.low.t} style={{ padding: 0 }}>
            <TideChart series={series} from={c.low.t - 6 * HOUR} to={c.low.t + 6 * HOUR} tz={tz} now={Date.now()} units={units} timeFormat={timeFormat} lat={loc.lat} lon={loc.lon} compact height={110} />
          </div>
        ))}
        {[
          ['Low tide', (c: LowTideCycle) => <strong className="gold num">{t(c.low.t)}</strong>],
          ['Height', (c: LowTideCycle) => <span className="num">{fmtHeight(c.low.h, units)}</span>],
          ['Rating', (c: LowTideCycle) => <span className={`badge rate-${c.rating}`}>{c.rating}</span>],
          ['Tidal range', (c: LowTideCycle) => <span className="num">{fmtHeight(c.range, units, 1)}{c.rangeIndex !== undefined && <span className="dim"> · {c.rangeIndex > 1.1 ? 'spring' : c.rangeIndex < 0.9 ? 'neap' : 'average'}</span>}</span>],
          ['Stays low', (c: LowTideCycle) => <span className="num">{c.lowBandBeforeMs !== undefined && c.lowBandAfterMs !== undefined ? `${t(c.low.t - c.lowBandBeforeMs)}–${t(c.low.t + c.lowBandAfterMs)}` : '—'}</span>],
          ['Daylight', (c: LowTideCycle) => <span>{isDaylight(c.low.t, loc) ? 'Yes' : 'After dark'}</span>],
        ].map(([label, render]) => (
          <Row key={label as string} label={label as string} cells={cycles.map((c) => (render as (c: LowTideCycle) => JSX.Element)(c))} />
        ))}
      </div>
    </section>
  );
}

function Row({ label, cells }: { label: string; cells: JSX.Element[] }) {
  return (
    <>
      <div className="rh">{label}</div>
      {cells.map((c, i) => <div key={i}>{c}</div>)}
    </>
  );
}

function BestWindows({ loc, series, now, until, conditions }: { loc: CoastalLocation; series: TideSeries; now: number; until: number; conditions: import('../lib/types').Conditions | undefined }) {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const addReminder = useStore((s) => s.addReminder);
  const [order, setOrder] = useState<'best' | 'date'>('best');
  const [toast, setToast] = useState<string>();
  const tz = loc.timezone;
  const { units, timeFormat, plannerDuration, daylightOnly } = settings;
  const windows = useMemo(
    () => coastalWindows(series, conditions, { durationHours: plannerDuration, lat: loc.lat, lon: loc.lon, tz, from: now, until }),
    [series, conditions, plannerDuration, loc.lat, loc.lon, tz, now, until],
  );
  const shown = windows.filter((w) => !daylightOnly || w.daylightFraction >= 0.75);
  const sorted = order === 'best' ? [...shown].sort((a, b) => b.score - a.score).slice(0, 10) : shown;
  const bestScore = Math.max(...shown.map((w) => w.score));

  const remind = async (w: CoastalWindow) => {
    await requestPermission();
    addReminder({
      id: uid(), locationId: loc.id, kind: 'on-date', enabled: true, createdAt: Date.now(),
      date: dayKey(w.cycle.low.t, tz), leadMinutes: Math.round((w.cycle.low.t - w.arrive) / 60_000) + 60,
    });
    setToast(`Reminder set for ${fmtDay(w.arrive, tz)}, one hour before you arrive.`);
    setTimeout(() => setToast(undefined), 3500);
  };
  const toCalendar = (w: CoastalWindow) => {
    const ics = buildIcs(
      [{ id: `win:${w.arrive}`, reminderId: 'window', fireAt: w.arrive - HOUR, eventAt: w.arrive, locationId: loc.id, title: `${loc.name}: low-tide outing`, body: `Arrive ${fmtTime(w.arrive, tz, timeFormat)}, low tide ${fmtTime(w.cycle.low.t, tz, timeFormat)} (${fmtHeight(w.cycle.low.h, units)}), leave by ${fmtTime(w.leave, tz, timeFormat)}.` }],
      `${loc.name} tides`,
    ).replace(/DTEND:[^\r]+/, `DTEND:${new Date(w.leave).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`);
    void exportCalendar(`low-tide-${dayKey(w.arrive, tz)}.ics`, ics);
  };

  return (
    <section aria-labelledby="windows-title" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="section-head">
        <div>
          <h2 id="windows-title" className="h-section">Best coastal windows</h2>
          <p>For each low tide, the arrival time that keeps the water lowest for your whole stay, with the weather, wind and waves forecast for that window.</p>
        </div>
      </div>
      <div className="toolbar">
        <span className="label">Time on the shore</span>
        <div className="seg" role="group" aria-label="Activity duration">
          {[1, 2, 3, 4].map((h) => (
            <button key={h} aria-pressed={plannerDuration === h} onClick={() => setSettings({ plannerDuration: h })}>{h} h</button>
          ))}
        </div>
        <label className="check"><input type="checkbox" checked={daylightOnly} onChange={(e) => setSettings({ daylightOnly: e.target.checked })} /> Daylight only</label>
        <div className="seg" role="group" aria-label="Sort windows">
          <button aria-pressed={order === 'best'} onClick={() => setOrder('best')}>Best first</button>
          <button aria-pressed={order === 'date'} onClick={() => setOrder('date')}>By date</button>
        </div>
      </div>
      {sorted.length === 0 && <div className="notice info"><p>No low tide in daylight fits this period. Turn off “Daylight only” or choose a longer horizon.</p></div>}
      <div className="windows">
        {sorted.map((w) => (
          <WindowRow key={w.cycle.low.t} w={w} loc={loc} series={series} isBest={w.score === bestScore} onRemind={() => remind(w)} onCalendar={() => toCalendar(w)} />
        ))}
      </div>
      {toast && <div className="toast" role="status">{toast}</div>}
    </section>
  );
}

function WindowRow({ w, loc, series, isBest, onRemind, onCalendar }: { w: CoastalWindow; loc: CoastalLocation; series: TideSeries; isBest: boolean; onRemind(): void; onCalendar(): void }) {
  const tz = loc.timezone;
  const { units, timeFormat } = useStore((s) => s.settings);
  const t = (x: number) => fmtTime(x, tz, timeFormat);
  const c = w.cycle;
  const k = w.conditions;
  const conditionsKnown = k.available || k.marineMissing === 'no-model';
  return (
    <article className={`window ${isBest ? 'is-best' : ''}`} aria-label={`Window on ${fmtDay(w.arrive, tz)}`}>
      <div className="when">
        <span className="day">{fmtDay(w.arrive, tz, { weekday: 'long', day: 'numeric', month: 'short' })}</span>
        <span className="arrive num">{t(w.arrive)}</span>
        <span className="span num">Arrive {t(w.arrive)}, leave {t(w.leave)}</span>
        <span className="score toolbar" style={{ gap: 6 }}>
          <span className={`badge rate-${c.rating}`}>{c.rating} low</span>
          {isBest && <span className="badge rate-Exceptional">Top pick</span>}
        </span>
      </div>
      <div className="facts">
        <div><span className="k">Low tide</span><span className="v num gold">{t(c.low.t)} · {fmtHeight(c.low.h, units)}</span></div>
        <div><span className="k">Falling tide</span><span className="v num">{c.prevHigh ? `${t(c.prevHigh.t)} to ${t(c.low.t)}` : '—'}</span></div>
        <div><span className="k">Rising tide</span><span className="v num">{c.nextHigh ? `${t(c.low.t)} to ${t(c.nextHigh.t)}` : '—'}</span></div>
        <div><span className="k">Water rises noticeably from</span><span className="v num">{w.lowBandEnds ? `${t(w.lowBandEnds)} · ${w.lowBandEnds > w.leave ? `${fmtDuration(w.lowBandEnds - w.leave)} after you leave` : `${fmtDuration(w.leave - w.lowBandEnds)} before you leave`}` : '—'}</span></div>
        <div><span className="k">Level when you leave</span><span className="v num">{fmtHeight(w.levelAtLeave, units)} · {w.fit.toLowerCase()}</span></div>
        <div>
          <span className="k">Weather</span>
          <span className="v">{k.available ? `${weatherLabel(k.weatherCode)}, ${fmtTemp(k.temperature, units)}${k.precipitation ? `, ${k.precipitation.toFixed(1)} mm` : ''}` : 'Not forecast yet'}</span>
        </div>
        <div><span className="k">Wind</span><span className="v num">{k.available ? `${fmtSpeed(k.windMax, units)} ${compass(k.windDirection)}, gusts ${fmtSpeed(k.gustMax, units)}` : 'Not forecast yet'}</span></div>
        <div><span className="k">Waves</span><span className="v num">{k.marineAvailable ? `${fmtHeight(k.waveMax, units, 1)}${k.swellPeriod ? `, swell ${Math.round(k.swellPeriod)} s` : ''}` : k.marineMissing === 'no-model' && conditionsKnown ? 'No wave model here' : 'Not forecast yet'}</span></div>
      </div>
      <div className="side">
        <div className="mini">
          <TideChart series={series} from={w.arrive - 2 * HOUR} to={w.leave + 2 * HOUR} tz={tz} now={Date.now()} units={units} timeFormat={timeFormat} lat={loc.lat} lon={loc.lon} compact height={64} showLowBands={false} />
        </div>
        {w.hazards.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {w.hazards.map((h) => <span key={h.text} className={`hazard ${h.severity}`}><IconAlert />{h.text}</span>)}
          </div>
        )}
        <div className="toolbar" style={{ gap: 6 }}>
          <button className="btn" onClick={onRemind}><IconBell />Remind me</button>
          <button className="btn" onClick={onCalendar}><IconCalendar />Add to calendar</button>
        </div>
      </div>
    </article>
  );
}
