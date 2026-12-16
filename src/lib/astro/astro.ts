// Sun and Moon ephemerides. Adapted from the SunCalc algorithms
// (c) Vladimir Agafonkin, BSD-2-Clause, based on formulas from
// "Astronomy Answers" (aa.quae.nl). Accuracy: about one minute for sun
// events and a few minutes for moon events — computed, not fetched.

const PI = Math.PI;
const rad = PI / 180;
const dayMs = 86_400_000;
const J1970 = 2440588;
const J2000 = 2451545;
const e = rad * 23.4397;

const toJulian = (t: number) => t / dayMs - 0.5 + J1970;
const fromJulian = (j: number) => (j + 0.5 - J1970) * dayMs;
const toDays = (t: number) => toJulian(t) - J2000;

const rightAscension = (l: number, b: number) => Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
const declination = (l: number, b: number) => Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
const azimuth = (H: number, phi: number, dec: number) => Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
const altitude = (H: number, phi: number, dec: number) => Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
const siderealTime = (d: number, lw: number) => rad * (280.16 + 360.9856235 * d) - lw;

function astroRefraction(h: number) {
  if (h < 0) h = 0;
  return 0.0002967 / Math.tan(h + 0.00312536 / (h + 0.08901179));
}

const solarMeanAnomaly = (d: number) => rad * (357.5291 + 0.98560028 * d);
function eclipticLongitude(M: number) {
  const C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const P = rad * 102.9372;
  return M + C + P + PI;
}
function sunCoords(d: number) {
  const M = solarMeanAnomaly(d);
  const L = eclipticLongitude(M);
  return { dec: declination(L, 0), ra: rightAscension(L, 0) };
}

export function sunPosition(t: number, lat: number, lng: number) {
  const lw = rad * -lng;
  const phi = rad * lat;
  const d = toDays(t);
  const c = sunCoords(d);
  const H = siderealTime(d, lw) - c.ra;
  return { azimuth: azimuth(H, phi, c.dec), altitude: altitude(H, phi, c.dec) };
}

const J0 = 0.0009;
const julianCycle = (d: number, lw: number) => Math.round(d - J0 - lw / (2 * PI));
const approxTransit = (Ht: number, lw: number, n: number) => J0 + (Ht + lw) / (2 * PI) + n;
const solarTransitJ = (ds: number, M: number, L: number) => J2000 + ds + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
const hourAngle = (h: number, phi: number, d: number) => Math.acos((Math.sin(h) - Math.sin(phi) * Math.sin(d)) / (Math.cos(phi) * Math.cos(d)));
const observerAngle = (height: number) => (-2.076 * Math.sqrt(height)) / 60;

function getSetJ(h: number, lw: number, phi: number, dec: number, n: number, M: number, L: number) {
  const w = hourAngle(h, phi, dec);
  const a = approxTransit(w, lw, n);
  return solarTransitJ(a, M, L);
}

export interface SunTimes {
  sunrise?: number;
  sunset?: number;
  dawn?: number; // civil
  dusk?: number;
  solarNoon: number;
  /** 'normal', or polar day/night. */
  polar?: 'day' | 'night';
}

/** Sun times for the solar day containing `t` (pass local noon for best results). */
export function sunTimes(t: number, lat: number, lng: number): SunTimes {
  const lw = rad * -lng;
  const phi = rad * lat;
  const dh = observerAngle(0);
  const d = toDays(t);
  const n = julianCycle(d, lw);
  const ds = approxTransit(0, lw, n);
  const M = solarMeanAnomaly(ds);
  const L = eclipticLongitude(M);
  const dec = declination(L, 0);
  const Jnoon = solarTransitJ(ds, M, L);
  const res: SunTimes = { solarNoon: fromJulian(Jnoon) };
  const pair = (angleDeg: number) => {
    const h0 = (angleDeg + dh) * rad;
    const Jset = getSetJ(h0, lw, phi, dec, n, M, L);
    if (Number.isNaN(Jset)) return undefined;
    const Jrise = Jnoon - (Jset - Jnoon);
    return [fromJulian(Jrise), fromJulian(Jset)] as const;
  };
  const sr = pair(-0.833);
  if (sr) [res.sunrise, res.sunset] = sr;
  else res.polar = sunPosition(res.solarNoon, lat, lng).altitude > 0 ? 'day' : 'night';
  const civil = pair(-6);
  if (civil) [res.dawn, res.dusk] = civil;
  return res;
}

function moonCoords(d: number) {
  const L = rad * (218.316 + 13.176396 * d);
  const M = rad * (134.963 + 13.064993 * d);
  const F = rad * (93.272 + 13.22935 * d);
  const l = L + rad * 6.289 * Math.sin(M);
  const b = rad * 5.128 * Math.sin(F);
  const dt = 385001 - 20905 * Math.cos(M);
  return { ra: rightAscension(l, b), dec: declination(l, b), dist: dt };
}

export function moonPosition(t: number, lat: number, lng: number) {
  const lw = rad * -lng;
  const phi = rad * lat;
  const d = toDays(t);
  const c = moonCoords(d);
  const H = siderealTime(d, lw) - c.ra;
  let h = altitude(H, phi, c.dec);
  h = h + astroRefraction(h);
  return { azimuth: azimuth(H, phi, c.dec), altitude: h, distance: c.dist };
}

export function moonIllumination(t: number) {
  const d = toDays(t);
  const s = sunCoords(d);
  const m = moonCoords(d);
  const sdist = 149598000;
  const phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra));
  const inc = Math.atan2(sdist * Math.sin(phi), m.dist - sdist * Math.cos(phi));
  const angle = Math.atan2(
    Math.cos(s.dec) * Math.sin(s.ra - m.ra),
    Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra),
  );
  return { fraction: (1 + Math.cos(inc)) / 2, phase: 0.5 + (0.5 * inc * (angle < 0 ? -1 : 1)) / PI };
}

export function moonPhaseName(phase: number): string {
  const names = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
  return names[Math.round(phase * 8) % 8];
}

/** Moonrise / moonset within [dayStart, dayStart + 24h). */
export function moonTimes(dayStart: number, lat: number, lng: number) {
  const hc = 0.133 * rad;
  const at = (hrs: number) => dayStart + hrs * 3_600_000;
  let h0 = moonPosition(dayStart, lat, lng).altitude - hc;
  let rise: number | undefined;
  let set: number | undefined;
  let ye = 0;
  for (let i = 1; i <= 24; i += 2) {
    const h1 = moonPosition(at(i), lat, lng).altitude - hc;
    const h2 = moonPosition(at(i + 1), lat, lng).altitude - hc;
    const a = (h0 + h2) / 2 - h1;
    const b = (h2 - h0) / 2;
    const xe = -b / (2 * a);
    ye = (a * xe + b) * xe + h1;
    const dRoots = b * b - 4 * a * h1;
    let roots = 0;
    let x1 = 0;
    let x2 = 0;
    if (dRoots >= 0) {
      const dx = Math.sqrt(dRoots) / (Math.abs(a) * 2);
      x1 = xe - dx;
      x2 = xe + dx;
      if (Math.abs(x1) <= 1) roots++;
      if (Math.abs(x2) <= 1) roots++;
      if (x1 < -1) x1 = x2;
    }
    if (roots === 1) {
      if (h0 < 0) rise = at(i + x1);
      else set = at(i + x1);
    } else if (roots === 2) {
      rise = at(i + (ye < 0 ? x2 : x1));
      set = at(i + (ye < 0 ? x1 : x2));
    }
    if (rise !== undefined && set !== undefined) break;
    h0 = h2;
  }
  const result: { rise?: number; set?: number; alwaysUp?: boolean; alwaysDown?: boolean } = { rise, set };
  if (rise === undefined && set === undefined) result[ye > 0 ? 'alwaysUp' : 'alwaysDown'] = true;
  return result;
}

/** Upper and lower lunar transits in [start, end): moon altitude max / min. */
export function moonTransits(start: number, end: number, lat: number, lng: number) {
  const step = 10 * 60_000;
  const out: { t: number; type: 'upper' | 'lower' }[] = [];
  let prev = moonPosition(start - step, lat, lng).altitude;
  let cur = moonPosition(start, lat, lng).altitude;
  for (let t = start; t < end; t += step) {
    const next = moonPosition(t + step, lat, lng).altitude;
    if (cur > prev && cur >= next) out.push({ t: refine(t, 1), type: 'upper' });
    if (cur < prev && cur <= next) out.push({ t: refine(t, -1), type: 'lower' });
    prev = cur;
    cur = next;
  }
  function refine(t: number, sign: number) {
    let best = t;
    let bestH = sign * moonPosition(t, lat, lng).altitude;
    for (let dt = -step; dt <= step; dt += 60_000) {
      const h = sign * moonPosition(t + dt, lat, lng).altitude;
      if (h > bestH) {
        bestH = h;
        best = t + dt;
      }
    }
    return best;
  }
  return out;
}
