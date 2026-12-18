import { useMemo, useState } from 'react';
import type { Conditions, CoastalLocation, TideSeries } from '../lib/types';
import { dailyOutlook, type Missing, type OutlookDay } from '../lib/planner/outlook';
import { compass, fmtHeight, fmtSpeed, fmtTemp } from '../lib/format';
import { fmtDay, fmtDuration, fmtTime, isSameDay, DAY } from '../lib/time';
import { weatherLabel } from '../lib/providers/openmeteo-conditions';
import { useStore } from '../state/store';
import { IconAlert, IconWindArrow } from './Icons';
import { Term } from './Glossary';

export const OUTLOOK_DAYS = 15;

export function useOutlook(loc: CoastalLocation, series: TideSeries | undefined, cond: { data?: Conditions; error?: string }, now: number) {
  const duration = useStore((s) => s.settings.plannerDuration);
  // Recompute at most every 10 minutes, not on every clock tick.
  const bucket = Math.floor(now / 600_000);
  return useMemo(
    () =>
      series
        ? dailyOutlook(series, cond.data, {
            lat: loc.lat, lon: loc.lon, tz: loc.timezone, now, days: OUTLOOK_DAYS, durationHours: duration,
            conditionsMissing: cond.data ? undefined : cond.error ? 'unavailable' : 'loading',
          })
        : [],
    [series, cond.data, cond.error, loc.lat, loc.lon, loc.timezone, duration, bucket],
  );
}

const missingText = (m: Missing) =>
  m === 'loading' ? 'Loading…' : m === 'unavailable' ? 'Unavailable' : m === 'no-model' ? 'No wave model here' : 'Not forecast yet';

function dayName(d: OutlookDay, now: number, tz: string, long = false) {
  if (isSameDay(d.start, now, tz)) return 'Today';
  if (isSameDay(d.start, now + DAY, tz)) return 'Tomorrow';
  return fmtDay(d.start, tz, long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short' });
}

function basisText(d: OutlookDay) {
  if (d.basis === 'full') return 'Rated on the tide, daylight, weather, wind and waves.';
  if (d.basis === 'no-waves') return 'Rated on the tide, daylight, weather and wind. Waves are not forecast this far ahead yet.';
  return d.weather.missing === 'loading' ? 'Rated on the tide and daylight while the weather loads.' : 'Rated on the tide and daylight only: no weather forecast for this day yet.';
}

/** Fifteen bars, one per day: height is the day's score, colour its verdict. */
export function OutlookStrip({ days, loc, now, selected, onPick }: { days: OutlookDay[]; loc: CoastalLocation; now: number; selected?: string; onPick(d: OutlookDay): void }) {
  const tz = loc.timezone;
  return (
    <div className="ol-strip" role="group" aria-label="Day ratings for the next 15 days">
      {days.map((d) => {
        const label = `${dayName(d, now, tz, true)}: ${d.verdict ? `${d.verdict} day${d.top ? ', one of the best' : ''}` : d.beyondTides ? 'beyond the tide forecast' : 'no low tide to plan'}${d.basis !== 'full' && d.verdict ? ` (${d.basis === 'no-waves' ? 'no wave forecast yet' : 'tide and daylight only'})` : ''}`;
        return (
          <button
            key={d.key}
            className={`ol-cell v-${d.verdict ?? 'none'} b-${d.basis} ${d.top ? 'is-top' : ''}`}
            aria-pressed={selected === d.key}
            aria-label={label}
            title={label}
            onClick={() => onPick(d)}
          >
            <span className="ol-wd">{isSameDay(d.start, now, tz) ? 'Now' : fmtDay(d.start, tz, { weekday: 'narrow' })}</span>
            <span className="ol-bar"><i style={{ height: `${d.score !== undefined ? Math.max(8, d.score) : 0}%` }} /></span>
            <span className="ol-dn num">{fmtDay(d.start, tz, { day: 'numeric' })}</span>
          </button>
        );
      })}
    </div>
  );
}

export function OutlookLegend() {
  return (
    <div className="ol-legend small dim" aria-hidden="true">
      <span><i className="v-Great" />Great</span>
      <span><i className="v-Good" />Good</span>
      <span><i className="v-Fair" />Fair</span>
      <span><i className="v-Poor" />Poor</span>
      <span><i className="hatch" />Tide and daylight only</span>
      <span><i className="dot" />Best days</span>
    </div>
  );
}

export function Outlook({ loc, series, conditions, now }: { loc: CoastalLocation; series: TideSeries; conditions: { data?: Conditions; error?: string }; now: number }) {
  const tz = loc.timezone;
  const days = useOutlook(loc, series, conditions, now);
  const duration = useStore((s) => s.settings.plannerDuration);
  const setSettings = useStore((s) => s.setSettings);
  const [open, setOpen] = useState<string>();
  const timeFormat = useStore((s) => s.settings.timeFormat);
  const c = conditions.data;
  const t = (x: number) => fmtTime(x, tz, timeFormat);
  const tops = days.filter((d) => d.top).sort((a, b) => a.start - b.start);

  const pick = (d: OutlookDay) => {
    setOpen((k) => (k === d.key ? undefined : d.key));
    requestAnimationFrame(() => document.getElementById(`ol-${d.key}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  };

  return (
    <section aria-labelledby="outlook-title" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="section-head">
        <div>
          <h1 id="outlook-title" className="h-section">15-day outlook</h1>
          <p>Each day’s best low-tide outing for your stay, with that day’s weather, wind and waves, <Term id="day-rating">rated</Term> Great to Poor. Wind, gusts and waves are the strongest expected in daylight.</p>
        </div>
        <div className="toolbar">
          <span className="label">Stay</span>
          <div className="seg" role="group" aria-label="Time on the shore">
            {[1, 2, 3, 4].map((h) => (
              <button key={h} aria-pressed={duration === h} onClick={() => setSettings({ plannerDuration: h })}>{h} h</button>
            ))}
          </div>
        </div>
      </div>

      <div className="panel ol-panel">
        <OutlookStrip days={days} loc={loc} now={now} selected={open} onPick={pick} />
        <OutlookLegend />
      </div>

      {tops.length > 0 && (
        <p className="small muted" style={{ margin: 0 }}>
          Best days: {tops.map((d, i) => (
            <span key={d.key}>{i > 0 && ' · '}<button className="link-btn" onClick={() => pick(d)}>{dayName(d, now, tz, true)}</button></span>
          ))}
        </p>
      )}

      <div className="ol-list" role="list">
        {days.map((d) => (
          <OutlookRow key={d.key} d={d} loc={loc} now={now} open={open === d.key} onToggle={() => pick(d)} t={t} />
        ))}
      </div>

      <p className="small dim" style={{ margin: 0 }}>
        {coverageText(series, c, tz)} Ratings compare days with one another; they describe the tide and the forecast, not whether the shore is safe.
      </p>
    </section>
  );
}

function coverageText(series: TideSeries, c: Conditions | undefined, tz: string) {
  const d = (x: number) => fmtDay(x, tz, { weekday: 'short', day: 'numeric', month: 'short' });
  const parts = [`Tides until ${d(series.end)}`];
  if (c && !c.weatherError && c.weatherEnd) parts.push(`weather and wind until ${d(c.weatherEnd)}`);
  if (c?.marineAvailable) parts.push(`waves until ${d(c.marineEnd)}`);
  return `Forecast reach: ${parts.join(', ')}.`;
}

function OutlookRow({ d, loc, now, open, onToggle, t }: { d: OutlookDay; loc: CoastalLocation; now: number; open: boolean; onToggle(): void; t(x: number): string }) {
  const tz = loc.timezone;
  const { units } = useStore((s) => s.settings);
  const setTab = useStore((s) => s.setTab);
  const setTidesDay = useStore((s) => s.setTidesDay);
  const w = d.best;
  const wx = d.weather;
  const sea = d.marine;
  const id = `ol-${d.key}`;

  let outing: JSX.Element;
  if (w) {
    outing = (
      <>
        <span className="gold num strong">{t(w.cycle.low.t)}</span>
        <span className="num"> · {fmtHeight(w.cycle.low.h, units, 1)}</span>
        <span className={`ol-rate rate-${w.cycle.rating}`}> {w.cycle.rating}</span>
        <span className="ol-sub num">Out {t(w.arrive)}–{t(w.leave)}{w.daylightFraction < 0.5 ? ' · dark' : ''}</span>
      </>
    );
  } else {
    outing = <span className="dim">{d.beyondTides ? 'Beyond the tide forecast' : d.lows.length ? 'Low tide already past' : 'No low tide this day'}</span>;
  }

  return (
    <div className={`ol-row ${open ? 'is-open' : ''} ${d.top ? 'is-top' : ''}`} id={id} role="listitem">
      <button className="ol-head" aria-expanded={open} aria-controls={`${id}-more`} onClick={onToggle}>
        <span className="ol-date">
          <span className="ol-dname">{dayName(d, now, tz)}</span>
          <span className="ol-dnum num">{fmtDay(d.start, tz, { day: 'numeric', month: 'short' })}</span>
        </span>
        <span className="ol-verdict">
          {d.verdict ? <span className={`chip v-${d.verdict} b-${d.basis}`}>{d.verdict}</span> : <span className="dim">—</span>}
          {d.top && <span className="ol-star" aria-label="One of the best days">•</span>}
          {w && w.hazards.length > 0 && <span className={`ol-flag ${w.hazards.some((h) => h.severity === 'warning') ? 'warning' : 'caution'}`} role="img" aria-label={`${w.hazards.length} ${w.hazards.length === 1 ? 'thing' : 'things'} to watch during the outing`}><IconAlert /></span>}
        </span>
        <span className="ol-out">{outing}</span>
        <span className="ol-wx">
          {wx.missing ? <span className="dim">{missingText(wx.missing)}</span> : (
            <>
              <span>{weatherLabel(wx.weatherCode)}</span>
              <span className="ol-sub num">{fmtTemp(wx.tempMax, units)}{wx.rainSum ? ` · ${wx.rainSum.toFixed(1)} mm` : ''}</span>
            </>
          )}
        </span>
        <span className="ol-wind">
          {wx.missing ? <span className="dim">—</span> : (
            <>
              <span className="num" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                {wx.windDirection !== undefined && <IconWindArrow deg={wx.windDirection} width={13} className="turq" />}
                {fmtSpeed(wx.windMax, units)}
              </span>
              <span className="ol-sub num">gusts {fmtSpeed(wx.gustMax, units)}</span>
            </>
          )}
        </span>
        <span className="ol-waves">
          {sea.missing ? <span className="dim">{sea.missing === 'not-yet' ? 'Waves: later' : sea.missing === 'no-model' ? 'No wave model' : '—'}</span> : (
            <>
              <span className="num">{fmtHeight(sea.waveMax, units, 1)}</span>
              <span className="ol-sub num">{sea.swellPeriod ? `swell ${Math.round(sea.swellPeriod)} s` : 'waves'}</span>
            </>
          )}
        </span>
      </button>

      {open && (
        <div className="ol-more" id={`${id}-more`}>
          <div className="facts">
            <div>
              <span className="k">Low tides</span>
              <span className="v num">
                {d.lows.length ? d.lows.map((c) => `${t(c.low.t)} · ${fmtHeight(c.low.h, units)} (${c.rating.toLowerCase()})`).join(', ') : '—'}
              </span>
            </div>
            {w && (
              <div>
                <span className="k">Best outing, {fmtDuration(w.durationMs)}</span>
                <span className="v num">
                  Arrive {t(w.arrive)}, leave {t(w.leave)} · {w.fit.toLowerCase()}
                  {w.lowBandEnds ? `; water rises noticeably from ${t(w.lowBandEnds)}` : ''}
                </span>
              </div>
            )}
            <div>
              <span className="k">Daylight</span>
              <span className="v num">{d.sunrise && d.sunset ? `${t(d.sunrise)} to ${t(d.sunset)}` : d.polar === 'day' ? 'Midnight sun' : d.polar === 'night' ? 'Polar night' : '—'}</span>
            </div>
            <div>
              <span className="k">Weather</span>
              <span className="v">
                {wx.missing ? missingText(wx.missing) : `${weatherLabel(wx.weatherCode)}, ${fmtTemp(wx.tempMin, units)} to ${fmtTemp(wx.tempMax, units)}${wx.rainSum !== undefined ? `, rain ${wx.rainSum.toFixed(1)} mm` : ''}${wx.rainChance !== undefined ? ` (${Math.round(wx.rainChance)}% chance)` : ''}`}
              </span>
            </div>
            <div>
              <span className="k">Wind in daylight</span>
              <span className="v num">{wx.missing ? missingText(wx.missing) : `Up to ${fmtSpeed(wx.windMax, units)} from ${compass(wx.windDirection)}, gusts ${fmtSpeed(wx.gustMax, units)}`}</span>
            </div>
            <div>
              <span className="k">Waves in daylight</span>
              <span className="v num">{sea.missing ? missingText(sea.missing) : `Up to ${fmtHeight(sea.waveMax, units, 1)}${sea.swellPeriod ? `, swell period ${Math.round(sea.swellPeriod)} s` : ''}`}</span>
            </div>
          </div>
          {w && w.hazards.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span className="label">During the outing</span>
              {w.hazards.map((h) => <span key={h.text} className={`hazard ${h.severity}`}><IconAlert />{h.text}</span>)}
            </div>
          )}
          <p className="small dim" style={{ margin: 0 }}>{basisText(d)}</p>
          {!d.beyondTides && (
            <div className="toolbar" style={{ gap: 6 }}>
              <button className="btn" onClick={() => { setTidesDay(d.key); setTab('tides'); window.scrollTo({ top: 0 }); }}>Tide curve for this day</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Compact version for the Overview screen. */
export function OutlookTeaser({ loc, series, conditions, now }: { loc: CoastalLocation; series: TideSeries; conditions: { data?: Conditions; error?: string }; now: number }) {
  const tz = loc.timezone;
  const days = useOutlook(loc, series, conditions, now);
  const setTab = useStore((s) => s.setTab);
  const setTidesDay = useStore((s) => s.setTidesDay);
  const tops = days.filter((d) => d.top).sort((a, b) => a.start - b.start);
  return (
    <section aria-labelledby="ol-teaser-title" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="section-head">
        <div>
          <h2 id="ol-teaser-title" className="h-section">Next 15 days</h2>
          <p>{tops.length ? <>Best days for a low-tide outing: <span className="gold">{tops.map((d) => dayName(d, now, tz, true)).join(' · ')}</span>.</> : 'No standout day in the next two weeks.'}</p>
        </div>
        <button className="btn" onClick={() => { setTab('planner'); window.scrollTo({ top: 0 }); }}>Open the 15-day outlook</button>
      </div>
      <div className="panel ol-panel">
        <OutlookStrip days={days} loc={loc} now={now} onPick={(d) => { if (!d.beyondTides) { setTidesDay(d.key); setTab('tides'); window.scrollTo({ top: 0 }); } }} />
        <OutlookLegend />
      </div>
    </section>
  );
}
