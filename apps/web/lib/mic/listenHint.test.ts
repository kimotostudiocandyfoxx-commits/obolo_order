import { describe, expect, it } from 'vitest';
import { listenHint, QUIET_MS } from './listenHint';

describe('the listening hint (client 2026-12-09)', () => {
  it('speaking: no hint and the quiet clock resets', () => {
    expect(listenHint(1000, 0.5, 5000)).toEqual({ quietSince: null, hint: false });
  });
  it('quiet starts the clock; the hint only after the quiet time', () => {
    const a = listenHint(null, 0.01, 1000);
    expect(a).toEqual({ quietSince: 1000, hint: false });
    expect(listenHint(a.quietSince, 0.01, 1000 + QUIET_MS - 1).hint).toBe(false);
    expect(listenHint(a.quietSince, 0.01, 1000 + QUIET_MS).hint).toBe(true);
  });
  it('a word in the quiet hides the hint again', () => {
    expect(listenHint(1000, 0.3, 9000).hint).toBe(false);
  });
});
