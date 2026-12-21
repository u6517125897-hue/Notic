import { describe, expect, it } from 'vitest';
import { isNative, nativePlatform, notificationId } from './native';

describe('native bridge', () => {
  it('is inactive in a browser or test run', () => {
    expect(isNative()).toBe(false);
    expect(nativePlatform()).toBeUndefined();
  });

  it('maps reminder ids to stable positive 32-bit notification ids', () => {
    const ids = Array.from({ length: 2000 }, (_, i) => `r${i}:before-low:${1_766_000_000_000 + i * 44_712_000}`);
    const nums = ids.map(notificationId);
    for (const n of nums) {
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThan(0);
      expect(n).toBeLessThanOrEqual(0x7fffffff);
    }
    expect(notificationId(ids[0])).toBe(nums[0]);
    expect(new Set(nums).size).toBe(nums.length);
  });
});
