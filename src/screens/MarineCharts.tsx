import { useMemo } from 'react';
import type { Conditions, CoastalLocation, TideSeries } from '../lib/types';
import { useStore } from '../state/store';
import { addDays, fmtDay, fmtTime, startOfDay, DAY, HOUR } from '../lib/time';
import { heightUnit, heightValue, type Units } from '../lib/format';
import { moonIllumination, sunTimes } from '../lib/astro/astro';
import { levelAt } from '../lib/tide/curve';
import { TimeChart, SERIES, nightSpans, type ChartPoint } from '../components/TimeChart';
import { Term } from '../components/Glossary';

const speed = (kmh: number, u: Units) => (u === 'imperial' ? kmh / 1.852 : kmh);
const speedUnit = (u: Units) => (u === 'imperial' ? 'kn' : 'km/h');
const temp = (c: number, u: Units) => (u === 'imperial' ? c * 1.8 + 32 : c);
const tempUnit = (u: Units) => (u === 'imperial' ? '°F' : '°C');

/** Days of each principal moon phase between two times (phase 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter). */
function moonMarkers(from: number, to: number, tz: string) {
  const out: { t: number; label: string }[] = [];
  const names = ['New', 'First qtr', 'Full', 'Last qtr'];
  for (let d = startOfDay(from, tz); d < to; d = addDays(d, 1, tz)) {
    const a = moonIllumination(d).phase;
    const b = moonIllumination(addDays(d, 1, tz)).phase;
    for (let k = 0; k < 4; k++) {
      const target = k / 4;
      const crosses = k === 0 ? b < a : a < target && b >= target;
      if (crosses) out.push({ t: d + 12 * HOUR, label: names[k] });
    }
  }
  return out;
}

export function MarineCharts({ loc, series, cond, now }: { loc: CoastalLocation; series?: TideSeries; cond: { data?: Conditions; error?: string }; now: number }) {
  const { units, timeFormat, chartDays } = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const tz = loc.timezone;
  const c = cond.data;
  const today = startOfDay(now, tz);
  const from = addDays(today, -1, tz);
  const to = addDays(today, chartDays, tz);
  const hU = heightUnit(units);
  const fmtH = (v: number) => `${v.toFixed(units === 'imperial' ? 1 : 2)} ${hU}`;
  const sun = (t: number) => sunTimes(t, loc.lat, loc.lon);
  const nights = useMemo(() => (chartDays <= 7 ? nightSpans(from, to, tz, sun) : undefined), [from, to, tz, chartDays, loc.lat, loc.lon]);

  const tide = useMemo(() => {
    if (!series) return undefined;
    const range: ChartPoint[] = [];
    const lowest: ChartPoint[] = [];
    for (let d = startOfDay(series.start, tz); d < series.end; d = addDays(d, 1, tz)) {
      const next = addDays(d, 1, tz);
      const ex = series.extremes.filter((e) => e.t >= d && e.t < next);
      const highs = ex.filter((e) => e.type === 'high').map((e) => e.h);
      const lows = ex.filter((e) => e.type === 'low').map((e) => e.h);
      if (highs.length && lows.length) range.push({ t: d, v: heightValue(Math.max(...highs) - Math.min(...lows), units) });
      if (lows.length) lowest.push({ t: d, v: heightValue(Math.min(...lows), units) });
    }
    const mean = range.length ? range.reduce((a, q) => a + q.v, 0) / range.length : undefined;
    // Weather effect: the modelled sea level including weather (or the gauge reading) minus the astronomical tide.
    const resid: ChartPoint[] = [];
    const src = series.observed ?? series.modelTotal;
    for (const q of src ?? []) {
      const pred = levelAt(series.curve, q.t);
      if (pred !== undefined) resid.push({ t: q.t, v: heightValue(q.h - pred, units) });
    }
    return { range, lowest, mean, resid, residKind: series.observed ? 'observed' : series.modelTotal ? 'model' : undefined };
  }, [series, tz, units]);

  const wx = useMemo(() => {
    const h = c?.hourly ?? [];
    const pick = (f: (x: (typeof h)[number]) => number | undefined, conv = (v: number) => v) =>
      h.flatMap((x) => {
        const v = f(x);
        return v === undefined ? [] : [{ t: x.t, v: conv(v) }];
      });
    const rainDaily: ChartPoint[] = [];
    if (c) {
      for (let d = from; d < to; d = addDays(d, 1, tz)) {
        const next = addDays(d, 1, tz);
        const hrs = h.filter((x) => x.t >= d && x.t < next && x.precipitation !== undefined);
        if (hrs.length >= 20) rainDaily.push({ t: d, v: hrs.reduce((a, x) => a + (x.precipitation ?? 0), 0) });
      }
    }
    return {
      wind: pick((x) => x.windSpeed, (v) => speed(v, units)),
      gust: pick((x) => x.windGusts, (v) => speed(v, units)),
      wave: pick((x) => x.waveHeight, (v) => heightValue(v, units)),
      swell: pick((x) => x.swellHeight, (v) => heightValue(v, units)),
      period: pick((x) => x.swellPeriod ?? x.wavePeriod),
      air: pick((x) => x.temperature, (v) => temp(v, units)),
      sea: pick((x) => x.seaTemperature, (v) => temp(v, units)),
      pressure: pick((x) => x.pressure),
      rain: pick((x) => x.precipitation),
      rainDaily,
    };
  }, [c, units, from, to, tz]);

  // Headline numbers for the chosen period.
  const inRange = (q: ChartPoint) => q.t >= today && q.t < to;
  const maxOf = (pts: ChartPoint[]) => pts.filter(inRange).reduce<ChartPoint | undefined>((a, q) => (!a || q.v > a.v ? q : a), undefined);
  const bigRange = tide && maxOf(tide.range);
  const lowestLow = tide?.lowest.filter(inRange).reduce<ChartPoint | undefined>((a, q) => (!a || q.v < a.v ? q : a), undefined);
  const gust = maxOf(wx.gust);
  const wave = maxOf(wx.wave);
  const seaNow = wx.sea.find((q) => q.t <= now && now < q.t + HOUR) ?? wx.sea[0];
  const day = (t: number) => fmtDay(t, tz, { weekday: 'short', day: 'numeric', month: 'short' });
  const when = (t: number) => `${day(t)}, ${fmtTime(t, tz, timeFormat)}`;
  const weatherMsg = cond.error ? `Weather unavailable: ${cond.error}` : c?.weatherError ? `Weather unavailable: ${c.weatherError}` : !c ? 'Loading the forecast…' : undefined;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="toolbar">
        <span className="label">Period</span>
        <div className="seg" role="group" aria-label="Chart period">
          {([3, 7, 16, 35] as const).map((d) => (
            <button key={d} aria-pressed={chartDays === d} onClick={() => setSettings({ chartDays: d })}>{d} days</button>
          ))}
        </div>
        <span className="small dim">From yesterday. Weather reaches 16 days, waves about 10, tides 35.</span>
      </div>

      <div className="instruments" role="list" aria-label="Highlights for the period">
        <div className="instrument" role="listitem">
          <span className="label">Biggest <Term id="range">tidal range</Term></span>
          <span className="v">{bigRange ? `${bigRange.v.toFixed(1)} ${hU}` : '—'}</span>
          <span className="s">{bigRange ? day(bigRange.t) : 'No tide data'}</span>
        </div>
        <div className="instrument" role="listitem">
          <span className="label">Lowest low tide</span>
          <span className="v">{lowestLow ? `${lowestLow.v.toFixed(units === 'imperial' ? 1 : 2)} ${hU}` : '—'}</span>
          <span className="s">{lowestLow ? `${day(lowestLow.t)} · above ${series?.datumShort}` : '—'}</span>
        </div>
        <div className="instrument" role="listitem">
          <span className="label">Strongest <Term id="gust">gust</Term></span>
          <span className="v">{gust ? `${Math.round(gust.v)} ${speedUnit(units)}` : '—'}</span>
          <span className="s">{gust ? when(gust.t) : weatherMsg ?? '—'}</span>
        </div>
        <div className="instrument" role="listitem">
          <span className="label">Biggest <Term id="wave-height">waves</Term></span>
          <span className="v">{wave ? `${wave.v.toFixed(1)} ${hU}` : '—'}</span>
          <span className="s">{wave ? when(wave.t) : c && !c.marineAvailable ? 'No wave model here' : '—'}</span>
        </div>
        <div className="instrument" role="listitem">
          <span className="label"><Term id="sea-temperature">Sea temperature</Term></span>
          <span className="v">{seaNow ? `${seaNow.v.toFixed(1)}${tempUnit(units)}` : '—'}</span>
          <span className="s">now</span>
        </div>
      </div>

      <h2 className="h-sub" style={{ margin: '6px 0 -4px' }}>Tides</h2>
      <TimeChart
        title="Tidal range each day"
        subtitle={<>Tall bars are <Term id="spring">spring tides</Term>: the sea goes out furthest. Short bars are <Term id="neap">neaps</Term>. Springs follow new and full moon by a day or two.</>}
        series={tide ? [{ id: 'range', label: 'Range', color: SERIES[0], kind: 'bars', points: tide.range, barMs: DAY }] : []}
        refs={tide?.mean !== undefined ? [{ v: tide.mean, label: 'Average' }] : undefined}
        markers={moonMarkers(from, to, tz)}
        from={from} to={to} tz={tz} now={now} timeFormat={timeFormat} fmt={fmtH} daily zero
        empty={series ? 'No tides in this period.' : 'Loading tides…'}
      />
      <TimeChart
        title="Lowest tide each day"
        subtitle={<>Height of the day’s lowest water above <Term id="datum">chart datum</Term> ({series?.datumShort ?? '—'}). Lower is better for rock pools, shellfish and reef walks.</>}
        series={tide ? [{ id: 'low', label: 'Lowest tide', color: SERIES[0], kind: 'line', points: tide.lowest }] : []}
        from={from} to={to} tz={tz} now={now} timeFormat={timeFormat} fmt={fmtH} daily minSpan={units === 'imperial' ? 1 : 0.3}
        empty="Loading tides…"
      />
      <TimeChart
        title={tide?.residKind === 'observed' ? 'Measured minus predicted sea level' : 'Weather effect on sea level'}
        subtitle={tide?.residKind === 'observed'
          ? <>The tide gauge reading minus the <Term id="astronomical-tide">predicted tide</Term>. Above zero, the sea is higher than the tide table: a <Term id="surge">surge</Term> from low pressure or onshore wind.</>
          : <>The ocean model’s sea level, which includes the weather, minus the <Term id="astronomical-tide">astronomical tide</Term>. Above zero, expect water higher than predicted (<Term id="surge">surge</Term>). The model is coarse; treat this as a trend.</>}
        series={tide?.resid.length ? [{ id: 'resid', label: 'Difference', color: SERIES[2], kind: 'line', points: tide.resid }] : []}
        refs={[{ v: 0, label: 'Tide table' }]}
        from={from} to={to} tz={tz} now={now} timeFormat={timeFormat} fmt={(v) => `${v >= 0 ? '+' : ''}${v.toFixed(2)} ${hU}`} minSpan={units === 'imperial' ? 0.6 : 0.2} nights={nights}
        empty="No measured or modelled sea level here to compare with the tide."
        footer={tide?.residKind === 'model' ? 'Only available within the ocean model’s forecast, about 8–10 days.' : undefined}
      />

      <h2 className="h-sub" style={{ margin: '6px 0 -4px' }}>Wind and sea</h2>
      <TimeChart
        title="Wind"
        subtitle={<>Average wind and <Term id="gust">gusts</Term>, in {speedUnit(units)}. Night is shaded on shorter periods.</>}
        series={[
          { id: 'wind', label: 'Wind', color: SERIES[0], kind: 'line', points: wx.wind },
          { id: 'gust', label: 'Gusts', color: SERIES[1], kind: 'line', points: wx.gust },
        ]}
        from={from} to={to} tz={tz} now={now} timeFormat={timeFormat} fmt={(v) => `${Math.round(v)} ${speedUnit(units)}`} zero nights={nights}
        empty={weatherMsg}
      />
      <TimeChart
        title="Waves"
        subtitle={<><Term id="wave-height">Significant wave height</Term> and the part of it that is <Term id="swell">swell</Term>; the rest is local <Term id="wind-waves">wind chop</Term>.</>}
        series={[
          { id: 'wave', label: 'All waves', color: SERIES[0], kind: 'area', points: wx.wave },
          { id: 'swell', label: 'Swell', color: SERIES[1], kind: 'line', points: wx.swell },
        ]}
        from={from} to={to} tz={tz} now={now} timeFormat={timeFormat} fmt={fmtH} zero nights={nights}
        empty={c && !c.marineAvailable ? 'The wave model has no data at this point. It covers open water; try a point slightly offshore.' : weatherMsg ?? 'No wave forecast for this period.'}
      />
      <TimeChart
        title="Swell period"
        subtitle={<>Seconds between wave crests. Longer <Term id="period">periods</Term> mean more powerful waves: 8–11 s is decent surf, 12 s and up is strong ground swell.</>}
        series={[{ id: 'period', label: 'Period', color: SERIES[2], kind: 'line', points: wx.period }]}
        refs={[{ v: 10, label: 'Good surf' }]}
        from={from} to={to} tz={tz} now={now} timeFormat={timeFormat} fmt={(v) => `${Math.round(v)} s`} zero nights={nights}
        empty={c && !c.marineAvailable ? 'No wave model here.' : weatherMsg ?? 'No wave forecast for this period.'}
      />

      <h2 className="h-sub" style={{ margin: '6px 0 -4px' }}>Weather</h2>
      <TimeChart
        title="Air and sea temperature"
        subtitle={`In ${tempUnit(units)}. The sea changes slowly; the air follows day and night.`}
        series={[
          { id: 'air', label: 'Air', color: SERIES[1], kind: 'line', points: wx.air },
          { id: 'sea', label: 'Sea', color: SERIES[0], kind: 'line', points: wx.sea },
        ]}
        from={from} to={to} tz={tz} now={now} timeFormat={timeFormat} fmt={(v) => `${Math.round(v)}${tempUnit(units)}`} minSpan={5} nights={nights}
        empty={weatherMsg}
      />
      <TimeChart
        title={chartDays <= 3 ? 'Rain each hour' : 'Rain each day'}
        subtitle="Millimetres of rain. 1 mm is light, over 10 mm in a day is a wet day."
        series={[{ id: 'rain', label: 'Rain', color: SERIES[0], kind: 'bars', points: chartDays <= 3 ? wx.rain : wx.rainDaily, barMs: chartDays <= 3 ? HOUR : DAY }]}
        from={from} to={to} tz={tz} now={now} timeFormat={timeFormat} fmt={(v) => `${v.toFixed(1)} mm`} zero minSpan={2} daily={chartDays > 3}
        empty={weatherMsg}
      />
      <TimeChart
        title="Air pressure"
        subtitle={<>In hPa. Falling <Term id="pressure">pressure</Term> usually brings wind and rain, and lets the sea rise a little.</>}
        series={[{ id: 'p', label: 'Pressure', color: SERIES[2], kind: 'line', points: wx.pressure }]}
        refs={[{ v: 1013, label: 'Average' }]}
        from={from} to={to} tz={tz} now={now} timeFormat={timeFormat} fmt={(v) => `${Math.round(v)} hPa`} minSpan={12} nights={nights}
        empty={weatherMsg}
      />
      <p className="small dim" style={{ margin: 0 }}>
        Tap or drag across a chart to read values; arrow keys work too. Every chart has a table view. Sources: {series?.attribution ?? 'tide provider'} Weather and waves: Open-Meteo (CC BY 4.0).
      </p>
    </div>
  );
}
