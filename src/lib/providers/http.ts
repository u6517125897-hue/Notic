export class ProviderError extends Error {
  constructor(message: string, public readonly provider: string, public readonly status?: number) {
    super(message);
    this.name = 'ProviderError';
  }
}

export async function fetchJson<T = unknown>(url: string, provider: string, init: RequestInit = {}, timeoutMs = 25_000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: ctrl.signal });
  } catch (e) {
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    throw new ProviderError(offline ? 'You are offline. Connect to the internet to refresh forecasts.' : `${provider} could not be reached (${(e as Error).name === 'AbortError' ? 'timed out' : 'network error'}).`, provider);
  } finally {
    clearTimeout(timer);
  }
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new ProviderError(`${provider} returned an unreadable response (HTTP ${res.status}).`, provider, res.status);
  }
  if (!res.ok) {
    const b = body as Record<string, unknown>;
    const msg = (b && (b.reason || b.error || b.errors || b.message)) as string | undefined;
    throw new ProviderError(`${provider}: ${typeof msg === 'string' ? msg : JSON.stringify(msg ?? res.statusText)}`, provider, res.status);
  }
  return body as T;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** YYYY-MM-DD in UTC. */
export function utcDate(t: number): string {
  return new Date(t).toISOString().slice(0, 10);
}
