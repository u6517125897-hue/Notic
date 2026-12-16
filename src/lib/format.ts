export type Units = 'metric' | 'imperial';

export function fmtHeight(m: number | undefined, units: Units = 'metric', digits = 2): string {
  if (m === undefined || Number.isNaN(m)) return '—';
  if (units === 'imperial') return `${(m * 3.28084).toFixed(1)} ft`;
  return `${m.toFixed(digits)} m`;
}

export function heightValue(m: number, units: Units): number {
  return units === 'imperial' ? m * 3.28084 : m;
}

export const heightUnit = (units: Units) => (units === 'imperial' ? 'ft' : 'm');

export function fmtSpeed(kmh: number | undefined, units: Units = 'metric'): string {
  if (kmh === undefined) return '—';
  return units === 'imperial' ? `${Math.round(kmh / 1.852)} kn` : `${Math.round(kmh)} km/h`;
}

export function fmtTemp(c: number | undefined, units: Units = 'metric'): string {
  if (c === undefined) return '—';
  return units === 'imperial' ? `${Math.round(c * 1.8 + 32)}°F` : `${Math.round(c)}°C`;
}

export function compass(deg: number | undefined): string {
  if (deg === undefined) return '—';
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return dirs[Math.round(((deg % 360) + 360) % 360 / 22.5) % 16];
}

/** Beaufort force from km/h. */
export function beaufort(kmh: number | undefined): number | undefined {
  if (kmh === undefined) return undefined;
  const limits = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118];
  const i = limits.findIndex((l) => kmh < l);
  return i === -1 ? 12 : i;
}
