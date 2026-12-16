import { useCallback, useEffect, useState } from 'react';
import type { CoastalLocation, Conditions, TideSeries } from '../lib/types';
import { loadConditions, loadTides, resolveSource } from '../lib/providers/registry';
import { useStore } from './store';

export interface Async<T> {
  data?: T;
  error?: string;
  loading: boolean;
  refresh(): void;
}

function useAsync<T>(key: string | undefined, loader: (force: boolean) => Promise<T>): Async<T> {
  const [state, setState] = useState<{ key?: string; data?: T; error?: string; loading: boolean }>({ loading: !!key });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    if (!key) return;
    let alive = true;
    setState((s) => ({ key, data: s.key === key ? s.data : undefined, loading: true }));
    loader(nonce > 0)
      .then((data) => alive && setState({ key, data, loading: false }))
      .catch((e: Error) => alive && setState({ key, error: e.message, loading: false }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, nonce]);
  const refresh = useCallback(() => setNonce((n) => n + 1), []);
  return { ...(state.key === key ? state : { loading: true }), refresh };
}

export function useTides(loc: CoastalLocation | undefined): Async<TideSeries> {
  const keys = useStore((s) => s.settings.keys);
  const source = loc ? resolveSource(loc, keys) : undefined;
  const key = loc ? `${loc.id}:${source}:${loc.timeOffsetMin ?? 0}:${keys.worldtides ? 1 : 0}:${keys.stormglass ? 1 : 0}` : undefined;
  return useAsync(key, (force) => loadTides(loc!, keys, force));
}

export function useConditions(loc: CoastalLocation | undefined): Async<Conditions> {
  const key = loc ? `${loc.lat.toFixed(2)},${loc.lon.toFixed(2)}` : undefined;
  return useAsync(key, (force) => loadConditions(loc!.lat, loc!.lon, force));
}

/** Current time, ticking every `ms`. */
export function useNow(ms = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    const onVis = () => document.visibilityState === 'visible' && setNow(Date.now());
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [ms]);
  return now;
}
