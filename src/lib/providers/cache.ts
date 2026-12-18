import { get, set, del } from 'idb-keyval';

interface Entry<T> {
  at: number;
  value: T;
}

const memory = new Map<string, Entry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

/** Memory + IndexedDB cache with TTL and request de-duplication. */
export async function cached<T>(key: string, ttlMs: number, loader: () => Promise<T>, force = false): Promise<T> {
  const now = Date.now();
  if (!force) {
    const m = memory.get(key) as Entry<T> | undefined;
    if (m && now - m.at < ttlMs) return m.value;
    try {
      const d = (await get(key)) as Entry<T> | undefined;
      if (d && now - d.at < ttlMs) {
        memory.set(key, d);
        return d.value;
      }
    } catch {
      /* IndexedDB unavailable (private mode): fall through to network */
    }
  }
  const pending = inflight.get(key) as Promise<T> | undefined;
  if (pending) return pending;
  const p = loader()
    .then(async (value) => {
      const entry = { at: Date.now(), value };
      memory.set(key, entry);
      try {
        await set(key, entry);
      } catch {
        /* ignore quota / availability errors */
      }
      return value;
    })
    .catch(async (err) => {
      // Offline or provider down: fall back to the last saved copy, however old.
      // It keeps its original timestamp, so the next visit tries the network again.
      const last = await stale<T>(key);
      if (last) return last.value;
      throw err;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

/** Last stored value regardless of age (for offline display). */
export async function stale<T>(key: string): Promise<{ at: number; value: T } | undefined> {
  const m = memory.get(key) as Entry<T> | undefined;
  if (m) return m;
  try {
    return (await get(key)) as Entry<T> | undefined;
  } catch {
    return undefined;
  }
}

export async function invalidate(key: string): Promise<void> {
  memory.delete(key);
  try {
    await del(key);
  } catch {
    /* ignore */
  }
}
