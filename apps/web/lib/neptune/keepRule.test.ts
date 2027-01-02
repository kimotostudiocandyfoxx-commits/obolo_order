import { describe, expect, it } from 'vitest';
import { keepStart, keepStep, type KeepEvent } from './keepRule';
const run = (evs: KeepEvent[]) => { let s = keepStart(), kept = 0; for (const e of evs) { const r = keepStep(s, e); s = r.state; if (r.keep) kept++; } return { s, kept }; };
describe('neptune keep rule (automatic, as Jupiter)', () => {
  it('keeps by itself 3 s after opening, once', () => { expect(run([{ type: 'open' }, { type: 'tick', dt: 2.9 }]).kept).toBe(0); expect(run([{ type: 'open' }, { type: 'tick', dt: 2 }, { type: 'tick', dt: 1.1 }, { type: 'tick', dt: 5 }, { type: 'close' }]).kept).toBe(1); });
  it('あそぶ makes the count wait; kept when the shell closes', () => { const r = run([{ type: 'open' }, { type: 'tick', dt: 1 }, { type: 'play' }, { type: 'tick', dt: 30 }]); expect(r.kept).toBe(0); expect(run([{ type: 'open' }, { type: 'play' }, { type: 'tick', dt: 30 }, { type: 'close' }]).kept).toBe(1); });
  it('a swipe throws it away: nothing is kept, not even on close', () => { expect(run([{ type: 'open' }, { type: 'tick', dt: 1 }, { type: 'swipe' }, { type: 'tick', dt: 9 }, { type: 'close' }]).kept).toBe(0); expect(run([{ type: 'open' }, { type: 'play' }, { type: 'swipe' }, { type: 'close' }]).kept).toBe(0); });
  it('closing before 3 s without playing keeps nothing', () => { expect(run([{ type: 'open' }, { type: 'tick', dt: 1 }, { type: 'close' }]).kept).toBe(0); });
});
