import type { CoastalLocation } from '../lib/types';
import { useConditions, useNow, useTides } from '../state/hooks';
import { useStore } from '../state/store';
import { lowTideCycles } from '../lib/tide/analysis';
import { fmtDay, fmtDuration, fmtTime, isSameDay, HOUR, dayKey } from '../lib/time';
import { fmtHeight, fmtSpeed, fmtTemp, compass } from '../lib/format';
import { TideChart, ChartLegend } from '../components/TideChart';
import { Watch } from '../components/Watch';
import { PlaceSearch } from '../components/PlaceSearch';
import { ConfidenceBadge, ErrorBlock, LoadingBlock, SafetyNote } from '../components/DataNotice';
import { IconWindArrow } from '../components/Icons';
import { conditionsAt, weatherLabel } from '../lib/providers/openmeteo-conditions';
import { sunTimes } from '../lib/astro/astro';
import { startOfDay } from '../lib/time';
import { levelAt } from '../lib/tide/curve';
import { OutlookTeaser } from '../components/Outlook';
import { CoastToday } from './MarineActivities';

export function Overview({ loc }: { loc: CoastalLocation }) {
  const tides = useTides(loc);
  const cond = useConditions(loc);
  const now = useNow(20_000);
  const { units, timeFormat } = useStore((s) => s.settings);
  const setTab = useStore((s) => s.setTab);
  const setTidesDay = useStore((s) => s.setTidesDay);
  const tz = loc.timezone;

  if (tides.error) return <div className="page"><div className="ov"><PlaceSearch /></div><ErrorBlock message={tides.error} onRetry={tides.refresh} /></div>;
  if (!tides.data) return <div className="page" aria-busy="true"><div className="ov"><PlaceSearch /><LoadingBlock height={420} /></div><LoadingBlock height={300} /></div>;

  const s = tides.data;
  const narrow = window.innerWidth < 700;
  const span = narrow ? { before: 3, after: 21 } : { before: 6, after: 30 };
  const cycles = lowTideCycles(s);
  const t = (x: number) => fmtTime(x, tz, timeFormat);
  const dayWord = (x: number) => (isSameDay(x, now, tz) ? 'Today' : isSameDay(x, now + 24 * HOUR, tz) ? 'Tomorrow' : fmtDay(x, tz, { weekday: 'long', day: 'numeric', month: 'long' }));
  const c = conditionsAt(cond.data, now);
  const sun = sunTimes(startOfDay(now, tz) + 12 * HOUR, loc.lat, loc.lon);
  const lastObs = s.observed?.[s.observed.length - 1];
  const obs = lastObs && now - lastObs.t < 2 * HOUR ? lastObs : undefined;
  const predAtObs = obs && levelAt(s.curve, obs.t);
  const upcomingLows = cycles.filter((c) => c.low.t > now).slice(0, 6);

  return (
    <div className="page">
      <div className="ov">
      <PlaceSearch />
      {Date.now() - s.fetchedAt > 12 * HOUR && (
        <div className="notice info" role="status">
          <p>Showing the forecast saved {fmtDay(s.fetchedAt, tz)} at {t(s.fetchedAt)}: {navigator.onLine ? 'the tide service could not be reached just now.' : 'you are offline.'} Tide predictions stay valid; weather may be out of date.</p>
        </div>
      )}
      <Watch loc={loc} series={s} cond={cond.data} now={now} units={units} timeFormat={timeFormat} />
      {obs && predAtObs !== undefined && (
        <p className="small dim" style={{ margin: 0, padding: '0 6px' }}>
          Measured by the tide gauge: {fmtHeight(obs.h, units)} at {t(obs.t)}, {fmtHeight(Math.abs(obs.h - predAtObs), units)} {obs.h >= predAtObs ? 'above' : 'below'} the prediction.
        </p>
      )}
      </div>

      <section className="chart-panel" aria-labelledby="cycle-title">
        <div className="chart-head">
          <h2 id="cycle-title" className="h-sub">Tide cycle, next {span.after} hours</h2>
          <div className="toolbar"><ChartLegend series={s} showObserved /><ConfidenceBadge series={s} /></div>
        </div>
        <TideChart series={s} from={now - span.before * HOUR} to={now + span.after * HOUR} tz={tz} now={now} units={units} timeFormat={timeFormat} lat={loc.lat} lon={loc.lon} title={`Tide cycle, next ${span.after} hours`} />
        <div className="small dim" style={{ padding: '4px 18px 6px' }}>Tap or drag across the curve for the level at any time. Arrow keys work too.</div>
      </section>

      <section aria-labelledby="coming-title" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="section-head">
          <h2 id="coming-title" className="h-section">Coming low tides</h2>
          <button className="btn" onClick={() => setTab('planner')}>Open the 30-day planner</button>
        </div>
        <div className="timeline">
          {upcomingLows.map((c) => (
            <button
              key={c.low.t}
              className="tl-item is-low"
              style={{ border: 0, textAlign: 'left', cursor: 'pointer', color: 'inherit' }}
              onClick={() => { setTidesDay(dayKey(c.low.t, tz)); setTab('tides'); }}
            >
              <span className="tl-type">{dayWord(c.low.t)}</span>
              <span className="tl-time num">{t(c.low.t)}</span>
              <span className="tl-h num">{fmtHeight(c.low.h, units)}</span>
              <span style={{ marginTop: 4 }}><span className={`badge rate-${c.rating}`}>{c.rating}</span></span>
            </button>
          ))}
        </div>
      </section>

      <OutlookTeaser loc={loc} series={s} conditions={cond} now={now} />

      <CoastToday loc={loc} series={s} cond={cond} now={now} />

      <section aria-labelledby="cond-title" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="section-head">
          <h2 id="cond-title" className="h-section">Conditions now</h2>
          <button className="btn" onClick={() => setTab('marine')}>Wind, waves and weather</button>
        </div>
        {cond.error && <ErrorBlock message={cond.error} onRetry={cond.refresh} />}
        {cond.data?.weatherError && <ErrorBlock message={`Weather and wind unavailable: ${cond.data.weatherError}`} onRetry={cond.refresh} />}
        <div className="instruments">
          <div className="instrument">
            <span className="label">Wind</span>
            <span className="v num" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {c?.windDirection !== undefined && <IconWindArrow deg={c.windDirection} width={18} className="turq" />}
              {fmtSpeed(c?.windSpeed, units)}
            </span>
            <span className="s">{compass(c?.windDirection)} · gusts {fmtSpeed(c?.windGusts, units)}</span>
          </div>
          <div className="instrument">
            <span className="label">Waves</span>
            <span className="v num">{c?.waveHeight !== undefined ? fmtHeight(c.waveHeight, units, 1) : '—'}</span>
            <span className="s">{c?.wavePeriod !== undefined ? `${Math.round(c.wavePeriod)} s from ${compass(c.waveDirection)}` : cond.data && !cond.data.marineAvailable ? 'No wave model here' : '—'}</span>
          </div>
          <div className="instrument">
            <span className="label">Weather</span>
            <span className="v num">{fmtTemp(c?.temperature, units)}</span>
            <span className="s">{weatherLabel(c?.weatherCode)} · {c?.cloudCover !== undefined ? `${Math.round(c.cloudCover)}% cloud` : '—'}</span>
          </div>
          <div className="instrument">
            <span className="label">Sea temperature</span>
            <span className="v num">{fmtTemp(c?.seaTemperature, units)}</span>
            <span className="s">{c?.pressure !== undefined ? `${Math.round(c.pressure)} hPa` : '—'}</span>
          </div>
          <div className="instrument">
            <span className="label">Daylight</span>
            <span className="v num">{sun.sunrise ? t(sun.sunrise) : '—'} <small>to</small> {sun.sunset ? t(sun.sunset) : '—'}</span>
            <span className="s">{sun.sunrise && sun.sunset ? `${fmtDuration(sun.sunset - sun.sunrise)} of daylight` : sun.polar === 'day' ? 'Midnight sun' : 'Polar night'}</span>
          </div>
        </div>
      </section>

      <SafetyNote />
    </div>
  );
}
