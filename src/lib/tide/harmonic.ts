// Least-squares harmonic tidal analysis.
//
// Fits the classic astronomical constituents to an hourly sea-level record and
// predicts forward. Nodal modulation (18.6 yr) is absorbed into the fitted
// amplitudes, which is accurate for predictions within a few months of the
// analysis window. This is the same principle national hydrographic offices use,
// but applied to modelled (not observed) sea level, so its accuracy is bounded
// by the model's representation of the coast.

/** Constituent angular speeds in degrees per hour. */
export const CONSTITUENTS: Record<string, number> = {
  M2: 28.9841042, S2: 30.0, N2: 28.4397295, K2: 30.0821373, K1: 15.0410686, O1: 13.9430356,
  P1: 14.9589314, Q1: 13.3986609, M4: 57.9682084, MS4: 58.9841042, MN4: 57.4238337, M6: 86.9523127,
  '2N2': 27.8953548, MU2: 27.9682084, NU2: 28.5125831, L2: 29.5284789, T2: 29.9589333, J1: 15.5854433,
  OO1: 16.1391017, M1: 14.4966939, '2Q1': 12.8542862, RHO1: 13.4715145, MK3: 44.0251729, M3: 43.4761563,
  '2SM2': 31.0158958, M8: 115.9364166, LAM2: 29.4556253, Mf: 1.0980331, Mm: 0.5443747, Sa: 0.0410686,
  Ssa: 0.0821373, MSf: 1.0158958, S4: 60.0, '2MK3': 42.9271398, SN4: 58.4397295, MK4: 59.0662415,
  '2MS6': 87.9682084, '2MN6': 86.407938, MSN6: 87.4238337, '2SM6': 88.9841042, MSK6: 89.0662415, S1: 15.0,
};

/** Rayleigh criterion: constituents need ~1/|Δω| of record to be separated. */
function selectConstituents(recordHours: number): string[] {
  const names = Object.keys(CONSTITUENTS);
  // Greedy: keep constituents in priority order unless too close to one already kept.
  const kept: string[] = [];
  for (const n of names) {
    const w = CONSTITUENTS[n];
    if (w > 0 && 360 / w > recordHours) continue; // period longer than record
    const clash = kept.some((k) => {
      const dw = Math.abs(CONSTITUENTS[k] - w);
      return dw === 0 || 360 / dw > recordHours;
    });
    if (!clash) kept.push(n);
  }
  return kept;
}

export interface HarmonicModel {
  t0: number;
  mean: number;
  constituents: { name: string; speed: number; amplitude: number; phaseDeg: number; a: number; b: number }[];
  residualRms: number;
  samples: number;
}

function solveSymmetric(A: Float64Array[], b: Float64Array): Float64Array {
  // Gaussian elimination with partial pivoting (A is small: < 100x100).
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    if (p !== i) {
      [A[i], A[p]] = [A[p], A[i]];
      const tmp = b[i]; b[i] = b[p]; b[p] = tmp;
    }
    const piv = A[i][i] || 1e-12;
    for (let r = i + 1; r < n; r++) {
      const f = A[r][i] / piv;
      if (f === 0) continue;
      for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
      b[r] -= f * b[i];
    }
  }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i];
    for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c];
    x[i] = s / (A[i][i] || 1e-12);
  }
  return x;
}

export function fitHarmonics(times: number[], heights: number[], t0 = times[times.length - 1]): HarmonicModel {
  if (times.length < 48) throw new Error('Not enough sea-level samples for harmonic analysis');
  const recordHours = (times[times.length - 1] - times[0]) / 3_600_000;
  const names = selectConstituents(recordHours);
  const w = names.map((n) => (CONSTITUENTS[n] * Math.PI) / 180);
  const m = 1 + 2 * w.length;
  const A = Array.from({ length: m }, () => new Float64Array(m));
  const b = new Float64Array(m);
  const row = new Float64Array(m);
  for (let k = 0; k < times.length; k++) {
    const h = (times[k] - t0) / 3_600_000;
    row[0] = 1;
    for (let j = 0; j < w.length; j++) {
      row[1 + 2 * j] = Math.cos(w[j] * h);
      row[2 + 2 * j] = Math.sin(w[j] * h);
    }
    const y = heights[k];
    for (let i = 0; i < m; i++) {
      const ri = row[i];
      b[i] += ri * y;
      const Ai = A[i];
      for (let j = i; j < m; j++) Ai[j] += ri * row[j];
    }
  }
  for (let i = 0; i < m; i++) for (let j = 0; j < i; j++) A[i][j] = A[j][i];
  const x = solveSymmetric(A, b);
  const model: HarmonicModel = {
    t0,
    mean: x[0],
    constituents: names.map((name, j) => {
      const a = x[1 + 2 * j];
      const bb = x[2 + 2 * j];
      return {
        name,
        speed: CONSTITUENTS[name],
        a,
        b: bb,
        amplitude: Math.hypot(a, bb),
        phaseDeg: ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360,
      };
    }),
    residualRms: 0,
    samples: times.length,
  };
  let se = 0;
  for (let k = 0; k < times.length; k++) se += (predict(model, times[k]) - heights[k]) ** 2;
  model.residualRms = Math.sqrt(se / times.length);
  return model;
}

export function predict(model: HarmonicModel, t: number): number {
  const h = (t - model.t0) / 3_600_000;
  let s = model.mean;
  for (const c of model.constituents) {
    const wh = ((c.speed * Math.PI) / 180) * h;
    s += c.a * Math.cos(wh) + c.b * Math.sin(wh);
  }
  return s;
}
