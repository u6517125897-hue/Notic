export type ProviderId = 'noaa' | 'openmeteo' | 'worldtides' | 'stormglass';

export interface TidePoint {
  t: number; // epoch ms
  h: number; // metres relative to the series datum
}

export interface TideExtreme extends TidePoint {
  type: 'high' | 'low';
}

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export interface TideSeries {
  provider: ProviderId;
  providerName: string;
  /** What the main curve represents. */
  kind: 'official-prediction' | 'commercial-prediction' | 'harmonic-model';
  /** Plain-language description of the vertical reference. */
  datum: string;
  datumShort: string;
  curve: TidePoint[];
  curveMethod: 'provider' | 'cosine-interpolated' | 'harmonic';
  extremes: TideExtreme[];
  /** Coverage of the prediction. */
  start: number;
  end: number;
  /** Secondary model curve that includes weather effects (Open-Meteo). */
  modelTotal?: TidePoint[];
  /** Observed water level, where a sensor exists (NOAA). */
  observed?: TidePoint[];
  station?: { id: string; name: string; distanceKm?: number };
  confidence: {
    level: ConfidenceLevel;
    summary: string;
    notes: string[];
  };
  attribution: string;
  fetchedAt: number;
}

export interface CoastalLocation {
  id: string;
  name: string;
  region?: string;
  country?: string;
  lat: number;
  lon: number;
  timezone: string;
  kind: 'noaa-station' | 'point';
  noaaStationId?: string;
  noaaStationType?: 'R' | 'S';
  /** Tide source chosen by the user; 'auto' picks the best available. */
  source: 'auto' | ProviderId;
  /** Optional local calibration: shift predicted times by N minutes. */
  timeOffsetMin?: number;
  /** Compass direction the beach faces, looking out to sea (degrees). Unset: estimated from the waves. */
  facing?: number;
  addedAt: number;
}

export interface HourlyConditions {
  t: number;
  temperature?: number;
  apparentTemperature?: number;
  precipitation?: number;
  precipitationProbability?: number;
  cloudCover?: number;
  pressure?: number;
  windSpeed?: number; // km/h
  windDirection?: number;
  windGusts?: number;
  weatherCode?: number;
  isDay?: boolean;
  waveHeight?: number;
  wavePeriod?: number;
  waveDirection?: number;
  swellHeight?: number;
  swellPeriod?: number;
  swellDirection?: number;
  windWaveHeight?: number;
  seaTemperature?: number;
}

export interface Conditions {
  timezone: string;
  hourly: HourlyConditions[];
  weatherEnd: number;
  marineEnd: number;
  marineAvailable: boolean;
  /** Set when the weather model was unreachable but marine data loaded. */
  weatherError?: string;
  fetchedAt: number;
}
