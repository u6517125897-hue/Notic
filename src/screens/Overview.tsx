import type { CoastalLocation } from '../lib/types';
import { useConditions, useNow, useTides } from '../state/hooks';
import { useStore } from '../state/store';
import { tideState, lowTideCycles } from '../lib/tide/analysis';
import { fmtDay, fmtDuration, fmtRelative, fmtTime, isSameDay, HOUR, dayKey } from '../lib/time';
import { fmtHeight, fmtSpeed, fmtTemp, compass } from '../lib/format';
import { TideChart, ChartLegend } from '../components/TideChart';
import { TideGauge } from '../components/Gauge';
import { ConfidenceBadge, ErrorBlock, LoadingBlock, SafetyNote } from '../components/DataNotice';
import { IconArrowDown, IconArrowUp, IconTurn, IconWindArrow } from '../components/Icons';
import { conditionsAt, weatherLabel } from '../lib/providers/openmeteo-conditions';
import { sunTimes } from '../lib/astro/astro';
import { startOfDay } from '../lib/time';
import { levelAt } from '../lib/tide/curve';
import { OutlookTeaser } from '../components/Outlook';
import { CoastToday } from './MarineActivities';
import { Term } from '../components/Glossary';

export function Overview({ loc }: { loc: CoastalLocation }) {
  const tides = useTides(loc);
  const cond = useConditions(loc);
  const now = useNow(20_000);
  const { units, timeFormat } = useStore((s) => s.settings);
  const setTab = useStore((s) => s.setTab);
  const setTidesDay = useStore((s) => s.setTidesDay);
  const tz = loc.timezone;

  if (tides.error) return <div className="page"><ErrorBlock message={tides.error} onRetry={tides.refresh} /></div>;
  if (!tides.data) return <div className="page" aria-busy="true"><LoadingBlock height={300} /><LoadingBlock height={340} /></div>;

  const s = tides.data;
  const narrow = window.innerWidth < 700;
  const span = narrow ? { before: 3, after: 21 } : { before: 6, after: 30 };
  const st = tideState(s, now);
  const next = st.nextLow;
  const cycles = lowTideCycles(s);
  const nextCycle = next && cycles.find((c) => c.low.t === next.t);
  const t = (x: number) => fmtTime(x, tz, timeFormat);
  const dayWord = (x: number) => (isSameDay(x, now, tz) ? 'Today' : isSameDay(x, now + 24 * HOUR, tz) ? 'Tomorrow' : fmtDay(x, tz, { weekday: 'long', day: 'numeric', month: 'long' }));
  const c = conditionsAt(cond.data, now);
  const sun = sunTimes(startOfDay(now, tz) + 12 * HOUR, loc.lat, loc.lon);
  const lastObs = s.observed?.[s.observed.length - 1];
  const obs = lastObs && now - lastObs.t < 2 * HOUR ? lastObs : undefined;
  const predAtObs = obs && levelAt(s.curve, obs.t);
  const prevHigh = [...s.extremes].reverse().find((e) => e.type === 'high' && e.t <= now);
  const upcomingLows = cycles.filter((c) => c.low.t > now).slice(0, 6);
  const [hh, mm] = next ? t(next.t).split(/[: ]/) : [];
  const ampm = next && timeFormat === '12h' ? t(next.t).split(' ')[1] : undefined;

  return (
    <div className="page">
      {Date.now() - s.fetchedAt > 12 * HOUR && (
        <div className="notice info" role="status">
          <p>Showing the forecast saved {fmtDay(s.fetchedAt, tz)} at {t(s.fetchedAt)}: {navigator.onLine ? 'the tide service could not be reached just now.' : 'you are offline.'} Tide predictions stay valid; weather may be out of date.</p>
        </div>
      )}
      <section className="hero" aria-labelledby="next-low-title">
        <div className="hero-main">
          <h1 id="next-low-title" className="hero-kicker">Next low tide · {next ? dayWord(next.t) : '—'}</h1>
          {next ? (
            <>
              <div className="hero-time num" aria-label={`at ${t(next.t)}`}>
                {hh}:{mm}
                {ampm && <span className="ampm">{ampm}</span>}
              </div>
              <div className="hero-height num">{fmtHeight(next.h, units)} <span className="dim small" style={{ color: 'var(--silver-dim)' }}>above <Term id={s.datumShort.includes('LAT') ? 'lat' : s.datumShort === 'MLLW' ? 'mllw' : 'datum'}>{s.datumShort}</Term></span></div>
              <div className="hero-count">
                <span className="big num">{fmtDuration(next.t - now)}</span>
                <span className="hero-day">until low water</span>
              </div>
              {st.turning && st.lastLow ? (
                <div className="turning-line"><IconTurn /> The tide has turned: rising since {t(st.lastLow.t)}{st.nextHigh ? `, high water at ${t(st.nextHigh.t)}` : ''}.</div>
              ) : (
                <div className="small muted" style={{ marginTop: 4 }}>
                  The water starts rising again from {t(next.t)}
                  {nextCycle?.lowBandAfterMs !== undefined && <> and stays near its lowest until about {t(next.t + nextCycle.lowBandAfterMs)}</>}.
                </div>
              )}
              {nextCycle && (
                <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span className={`badge rate-${nextCycle.rating}`}>{nextCycle.rating} low</span>
                  <span className="small dim"><Term id="rating-low">compared with</Term> the next {Math.round((s.end - now) / (24 * HOUR))} days</span>
                </div>
              )}
            </>
          ) : (
            <p className="muted">No low tide in the forecast period.</p>
          )}
        </div>
        <div className="hero-side">
          <TideGauge state={st} units={units} />
          <div className="hero-facts">
            <div className="fact">
              <span className="k">Water now (predicted)</span>
              <span className="v num">{fmtHeight(st.level, units)}</span>
              <span className="sub" style={{ display: 'flex', alignItems: 'center', gap: 6, color: st.direction === 'rising' ? 'var(--turquoise)' : 'var(--silver)' }}>
                {st.direction === 'rising' ? <IconArrowUp width={14} /> : <IconArrowDown width={14} />}
                {st.direction === 'rising' ? 'Rising' : 'Falling'}
                {st.rate !== undefined && ` ${fmtHeight(Math.abs(st.rate), units)}/h`}
              </span>
              {obs && predAtObs !== undefined && (
                <span className="sub">
                  Observed {fmtHeight(obs.h, units)} at {t(obs.t)}, {fmtHeight(Math.abs(obs.h - predAtObs), units)} {obs.h >= predAtObs ? 'above' : 'below'} prediction
                </span>
              )}
            </div>
            <div className="fact">
              <span className="k">Previous high</span>
              <span className="v num">{prevHigh ? t(prevHigh.t) : '—'}</span>
              <span className="sub">{prevHigh ? `${fmtHeight(prevHigh.h, units)} · ${fmtRelative(prevHigh.t, now)}` : ''}</span>
            </div>
            {st.direction === 'falling' ? (
              <div className="fact">
                <span className="k">Starts rising again</span>
                <span className="v num">{next ? fmtRelative(next.t, now) : '—'}</span>
                <span className="sub">{next ? `at low water, ${t(next.t)}` : ''}</span>
              </div>
            ) : (
              <div className="fact">
                <span className="k">Rising since</span>
                <span className="v num">{st.lastLow ? t(st.lastLow.t) : '—'}</span>
                <span className="sub">{st.lastLow ? `low water ${fmtRelative(st.lastLow.t, now)}, ${fmtHeight(st.lastLow.h, units)}` : ''}</span>
              </div>
            )}
            <div className="fact">
              <span className="k">Next high</span>
              <span className="v num">{st.nextHigh ? t(st.nextHigh.t) : '—'}</span>
              <span className="sub">{st.nextHigh ? `${fmtHeight(st.nextHigh.h, units)} · ${fmtRelative(st.nextHigh.t, now)}` : ''}</span>
            </div>
          </div>
        </div>
      </section>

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
