import { useMemo } from 'react';
import type { Conditions, CoastalLocation, TideSeries } from '../lib/types';
import { useStore } from '../state/store';
import { fmtDay, fmtTime, isSameDay, DAY, HOUR } from '../lib/time';
import { compass, fmtHeight, fmtSpeed } from '../lib/format';
import { estimateFacing, relationLabel } from '../lib/activities/shore';
import { SURF_LEVELS, surfDays, surfHours, type SurfLabel, type SurfLevel } from '../lib/activities/surf';
import { fishingDays, type FishLabel } from '../lib/activities/fishing';
import { TimeChart, SERIES } from '../components/TimeChart';
import { Term } from '../components/Glossary';
import { IconAlert } from '../components/Icons';
import { MoonCard, WaveSize, WaveTrain } from '../components/MarineVisuals';

const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

const surfChip = (l: SurfLabel) => (l === 'Very good' ? 'v-Great' : l === 'Good' ? 'v-Good' : l === 'Fair' ? 'v-Fair' : 'v-Poor');
const fishChip = (l: FishLabel) => (l === 'Excellent' ? 'v-Great' : l === 'Good' ? 'v-Good' : l === 'Fair' ? 'v-Fair' : 'v-Poor');

function dayName(t: number, now: number, tz: string) {
  if (isSameDay(t, now, tz)) return 'Today';
  if (isSameDay(t, now + DAY, tz)) return 'Tomorrow';
  return fmtDay(t, tz, { weekday: 'short', day: 'numeric', month: 'short' });
}

export function useSurf(loc: CoastalLocation, series: TideSeries | undefined, c: Conditions | undefined, now: number) {
  const level = useStore((s) => s.settings.surfLevel);
  const estimated = useMemo(() => estimateFacing(c), [c]);
  const facing = loc.facing ?? estimated;
  const bucket = Math.floor(now / (30 * 60_000));
  const hours = useMemo(
    () => surfHours(c, series, { level, facing, lat: loc.lat, lon: loc.lon, tz: loc.timezone, from: now - HOUR }),
    [c, series, level, facing, loc.lat, loc.lon, loc.timezone, bucket],
  );
  const days = useMemo(() => surfDays(hours, { tz: loc.timezone, from: now, days: 16 }).filter((d) => d.hasWaves), [hours, loc.timezone, bucket]);
  return { level, facing, estimated, hours, days };
}

export function useFishing(loc: CoastalLocation, series: TideSeries | undefined, c: Conditions | undefined, now: number, n = 15) {
  const bucket = Math.floor(now / (30 * 60_000));
  return useMemo(
    () => fishingDays(series, c, { lat: loc.lat, lon: loc.lon, tz: loc.timezone, from: now, days: n }),
    [series, c, loc.lat, loc.lon, loc.timezone, n, bucket],
  );
}

export function MarineSurf({ loc, series, cond, now }: { loc: CoastalLocation; series?: TideSeries; cond: { data?: Conditions; error?: string }; now: number }) {
  const { units, timeFormat } = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const update = useStore((s) => s.updateLocation);
  const tz = loc.timezone;
  const c = cond.data;
  const { level, facing, estimated, hours, days } = useSurf(loc, series, c, now);
  const t = (x: number) => fmtTime(x, tz, timeFormat);
  const current = hours.find((h) => h.t <= now && now < h.t + HOUR);
  const L = SURF_LEVELS[level];
  const chartTo = Math.min(now + 7 * DAY, (hours[hours.length - 1]?.t ?? now) + HOUR);

  if (cond.error) return <div className="notice error"><p>The wave forecast could not be loaded: {cond.error}</p></div>;
  if (c && !c.marineAvailable) return <div className="notice info"><p>The wave model has no data at this point, so there is no surf forecast. It covers open water: add a point slightly offshore of your spot in Locations.</p></div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="toolbar">
        <span className="label">Your level</span>
        <div className="seg" role="group" aria-label="Surfing level">
          {(Object.keys(SURF_LEVELS) as SurfLevel[]).map((k) => (
            <button key={k} aria-pressed={level === k} onClick={() => setSettings({ surfLevel: k })}>{SURF_LEVELS[k].name}</button>
          ))}
        </div>
        <label className="toolbar" style={{ gap: 8 }}>
          <span className="label"><Term id="facing">Beach faces</Term></span>
          <select
            className="input"
            value={loc.facing === undefined ? 'auto' : String(loc.facing)}
            onChange={(e) => update(loc.id, { facing: e.target.value === 'auto' ? undefined : Number(e.target.value) })}
          >
            <option value="auto">{estimated !== undefined ? `Auto (${compass(estimated)}, from the waves)` : 'Auto'}</option>
            {COMPASS.map((n, i) => <option key={n} value={i * 22.5}>{n}</option>)}
          </select>
        </label>
      </div>
      <p className="small dim" style={{ margin: 0 }}>
        {L.name}: waves of about {fmtHeight(L.ideal[0], units, 1)} to {fmtHeight(L.ideal[1], units, 1)} suit you best, with a <Term id="period">period</Term> of {L.goodPeriod} s or more and light or <Term id="offshore">offshore</Term> wind.
        {facing === undefined && ' Set which way the beach faces to rate the wind direction.'}
      </p>

      {current && (
        <div className="instruments">
          <div className="instrument">
            <span className="label">Surf now</span>
            <span className="v"><span className={`chip ${surfChip(current.label as SurfLabel)}`}>{current.label}</span></span>
            <span className="s num">{current.score.toFixed(1)} / 10</span>
          </div>
          <div className="instrument">
            <span className="label">Waves</span>
            <span className="v num">{fmtHeight(current.waveHeight, units, 1)}</span>
            <span className="s num">{current.period ? `${Math.round(current.period)} s period` : '—'}</span>
          </div>
          <div className="instrument">
            <span className="label">Wind</span>
            <span className="v num">{fmtSpeed(current.windSpeed, units)}</span>
            <span className="s">{current.windRelation ? relationLabel[current.windRelation] : '—'}</span>
          </div>
          <div className="instrument">
            <span className="label">Tide</span>
            <span className="v" style={{ fontSize: 16 }}>{current.tide?.label ?? '—'}</span>
            <span className="s">Many breaks work best around mid-tide</span>
          </div>
        </div>
      )}
      {current && (
        <div className="vis-grid">
          {current.period !== undefined && <WaveTrain period={current.period} />}
          <WaveSize height={current.waveHeight} units={units} />
        </div>
      )}

      <TimeChart
        title="Surf rating by hour"
        subtitle={`0–10 for ${/^[aeiou]/i.test(L.name) ? 'an' : 'a'} ${L.name.toLowerCase()} surfer. Dark hours score zero.`}
        series={[{ id: 'surf', label: 'Surf rating', color: SERIES[0], kind: 'bars', points: hours.map((h) => ({ t: h.t, v: h.score })), barMs: HOUR }]}
        refs={[{ v: 5.5, label: 'Good' }]}
        from={now - 2 * HOUR} to={chartTo} tz={tz} now={now} timeFormat={timeFormat} fmt={(v) => `${v.toFixed(1)} / 10`} zero minSpan={10}
        empty={c ? 'No wave forecast for the coming days.' : 'Loading the wave forecast…'}
      />

      <section aria-labelledby="surf-days" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 id="surf-days" className="h-sub">Best session each day</h2>
        <div className="ol-list" role="list">
          {days.map((d) => {
            const b = d.best;
            const top = d.top;
            return (
              <div key={d.day} className="act-row" role="listitem">
                <span className="act-day"><strong>{dayName(d.start, now, tz)}</strong></span>
                {b ? (
                  <>
                    <span className="act-when num"><strong className="gold">{t(b.start)}–{t(b.end)}</strong><span className={`chip ${surfChip(b.label)}`}>{b.label}</span></span>
                    <span className="act-facts num">
                      {fmtHeight(b.peak.waveHeight, units, 1)}{b.peak.period ? ` · ${Math.round(b.peak.period)} s` : ''} · {fmtSpeed(b.peak.windSpeed, units)}{b.peak.windRelation ? ` ${relationLabel[b.peak.windRelation].toLowerCase()}` : ''}{b.peak.tide ? ` · ${b.peak.tide.label.toLowerCase()}` : ''}
                    </span>
                    {(b.peak.notes.length > 0 || b.similar) && (
                      <span className="act-notes small dim">
                        {[...(b.similar ? [`Similar from ${t(b.similar.start)} to ${t(b.similar.end)}`] : []), ...b.peak.notes].join(' · ')}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="act-when dim">
                    {top ? (top.label === 'Flat' ? `Too small for your level (up to ${fmtHeight(top.waveHeight, units, 1)})` : top.label === 'Too big' ? `Too big for your level (${fmtHeight(top.waveHeight, units, 1)})` : `No good window. Best: ${t(top.t)}, ${top.label.toLowerCase()}, ${fmtHeight(top.waveHeight, units, 1)}`) : 'No daylight hours left'}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>
      <p className="small dim" style={{ margin: 0 }}>
        How it works: each hour scores wave size for your level (0–4), <Term id="swell">swell</Term> period (0–3) and wind (−3 to +3: light or <Term id="offshore">offshore</Term> is best, <Term id="onshore">onshore</Term> is worst). The wave model forecasts the open sea a few kilometres out; sandbanks, reefs and harbours change what actually breaks at your spot. Watch for <Term id="rip">rip currents</Term>, and check the surf with your own eyes before going in.
      </p>
    </div>
  );
}

export function MarineFishing({ loc, series, cond, now }: { loc: CoastalLocation; series?: TideSeries; cond: { data?: Conditions; error?: string }; now: number }) {
  const { timeFormat } = useStore((s) => s.settings);
  const tz = loc.timezone;
  const days = useFishing(loc, series, cond.data, now);
  const t = (x: number) => fmtTime(x, tz, timeFormat);
  const hours = days.flatMap((d) => d.hours);
  const current = hours.find((h) => h.t <= now && now < h.t + HOUR);

  if (!series) return <div className="notice info"><p>Loading tides…</p></div>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <p className="small muted" style={{ margin: 0 }}>
        Best times from the angler’s traditional rules: <Term id="solunar">solunar periods</Term>, <Term id="golden-hour">dawn and dusk</Term>, <Term id="moving-water">moving water</Term>, the <Term id="flood-fishing">early flood</Term>, new and full moon and an easing barometer. Strong gusts, big waves and storms count against a time.
      </p>
      <MoonCard loc={loc} now={now} timeFormat={timeFormat} />
      {current && (
        <div className="instruments">
          <div className="instrument">
            <span className="label">Fishing now</span>
            <span className="v"><span className={`chip ${fishChip(current.label)}`}>{current.label}</span></span>
            <span className="s num">{current.score.toFixed(1)} / 10</span>
          </div>
          <div className="instrument">
            <span className="label">Why</span>
            <span className="s" style={{ color: 'var(--white)', fontSize: 14 }}>{current.reasons.length ? current.reasons.join(' · ') : 'Nothing special this hour'}</span>
            {current.warnings.length > 0 && <span className="s">{current.warnings.join(' · ')}</span>}
          </div>
        </div>
      )}
      <TimeChart
        title="Fishing rating by hour, next 3 days"
        subtitle="0–10. Peaks line up with dawn, dusk, solunar periods and the strongest tidal flow."
        series={[{ id: 'fish', label: 'Fishing rating', color: SERIES[2], kind: 'bars', points: hours.map((h) => ({ t: h.t, v: h.score })), barMs: HOUR }]}
        refs={[{ v: 5, label: 'Good' }]}
        from={now - 2 * HOUR} to={now + 3 * DAY} tz={tz} now={now} timeFormat={timeFormat} fmt={(v) => `${v.toFixed(1)} / 10`} zero minSpan={10}
      />
      <section aria-labelledby="fish-days" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 id="fish-days" className="h-sub">Best times each day</h2>
        <div className="ol-list" role="list">
          {days.map((d) => (
            <div key={d.day} className="act-row" role="listitem">
              <span className="act-day">
                <strong>{dayName(d.start, now, tz)}</strong>
                <span className="small dim">{d.moon || `Solunar: ${d.solunar.ratingLabel.toLowerCase()}`}</span>
              </span>
              <span className="act-wins">
                {d.windows.length ? d.windows.map((w) => (
                  <span key={w.start} className="act-win">
                    <span className="act-when num"><strong className="gold">{t(w.start)}–{t(w.end)}</strong><span className={`chip ${fishChip(w.label)}`}>{w.label}</span></span>
                    <span className="small muted">{w.reasons.filter((r) => r !== d.moon).join(' · ') || 'Steady conditions'}</span>
                    {w.warnings.length > 0 && <span className="hazard caution small"><IconAlert />{w.warnings.join(' · ')}</span>}
                  </span>
                )) : <span className="dim">No standout time</span>}
              </span>
              {!d.weather && <span className="act-notes small dim">No weather forecast yet: wind and waves not counted.</span>}
            </div>
          ))}
        </div>
      </section>
      <p className="small dim" style={{ margin: 0 }}>
        These are rules of thumb anglers have used for generations, not a measurement of fish. Local knowledge beats any forecast: the best spots, baits and seasons depend on the species. Check local fishing rules and size limits.
      </p>
    </div>
  );
}

/** Overview card: today's best surf session and fishing window. */
export function CoastToday({ loc, series, cond, now }: { loc: CoastalLocation; series: TideSeries; cond: { data?: Conditions; error?: string }; now: number }) {
  const { units, timeFormat } = useStore((s) => s.settings);
  const setTab = useStore((s) => s.setTab);
  const setView = useStore((s) => s.setMarineView);
  const tz = loc.timezone;
  const surf = useSurf(loc, series, cond.data, now);
  const fish = useFishing(loc, series, cond.data, now, 2);
  const t = (x: number) => fmtTime(x, tz, timeFormat);
  const go = (v: 'surf' | 'fishing') => { setView(v); setTab('marine'); window.scrollTo({ top: 0 }); };
  // Today, or tomorrow once today's chances have passed.
  const surfDay = surf.days.find((d) => d.best);
  const fishDay = fish.find((d) => d.windows.length);
  const fw = fishDay?.windows.reduce((a, b) => (b.peak.score > a.peak.score ? b : a));
  return (
    <section aria-labelledby="coast-today" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="section-head">
        <h2 id="coast-today" className="h-section">Surf and fishing</h2>
      </div>
      <div className="instruments">
        <button className="instrument act-card" onClick={() => go('surf')}>
          <span className="label">Best surf · {SURF_LEVELS[surf.level].name.toLowerCase()}</span>
          {surfDay?.best ? (
            <>
              <span className="v num">{dayName(surfDay.start, now, tz)} {t(surfDay.best.start)}–{t(surfDay.best.end)}</span>
              <span className="s"><span className={`chip ${surfChip(surfDay.best.label)}`}>{surfDay.best.label}</span> {fmtHeight(surfDay.best.peak.waveHeight, units, 1)}{surfDay.best.peak.period ? `, ${Math.round(surfDay.best.peak.period)} s` : ''}</span>
            </>
          ) : (
            <>
              <span className="v">{cond.data ? (cond.data.marineAvailable ? 'No good surf soon' : 'No wave model here') : 'Loading…'}</span>
              <span className="s">See the surf forecast</span>
            </>
          )}
        </button>
        <button className="instrument act-card" onClick={() => go('fishing')}>
          <span className="label">Best fishing time</span>
          {fishDay && fw ? (
            <>
              <span className="v num">{dayName(fishDay.start, now, tz)} {t(fw.start)}–{t(fw.end)}</span>
              <span className="s"><span className={`chip ${fishChip(fw.label)}`}>{fw.label}</span> {fw.reasons.slice(0, 2).join(' · ')}</span>
            </>
          ) : (
            <>
              <span className="v">No standout time</span>
              <span className="s">See the fishing forecast</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
