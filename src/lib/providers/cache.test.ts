import { describe, expect, it } from 'vitest';
import { cached } from './cache';

describe('forecast cache', () => {
  it('falls back to the last saved forecast when the network fails', async () => {
    const first = await cached('t:offline', 1000, async () => ({ v: 1 }));
    const again = await cached('t:offline', 1000, async () => { throw new Error('offline'); }, true);
    expect(again).toEqual(first);
  });
  it('still reports errors when nothing was saved', async () => {
    await expect(cached('t:never', 1000, async () => { throw new Error('down'); })).rejects.toThrow('down');
  });
});
