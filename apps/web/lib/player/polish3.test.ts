import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import castData from '../planetTemplate/castWorks.json';
import { castGoodsCut } from '../planetTemplate/castWorks';
import { nudge } from '../planetTemplate/saturn';
import type { FloorState } from '../planetTemplate/motion';
import { BUZZ, buzz, canBuzz } from './haptics';
import { ATTRACT_EVERY_MS, ATTRACT_IDLE_MS } from './neptuneArcade';

const PUBLIC = join(__dirname, '../../public');
const cast = castData as { key: string }[];

describe('client 2026-12-07: polish round 3', () => {
  it("every resident's Uranus goods has its cut-out (it turns on the pedestal like a member's goods)", () => {
    for (const c of cast) {
      const src = castGoodsCut(c as never);
      expect(src).toMatch(/goods-cut\.webp$/);
      expect(existsSync(join(PUBLIC, src)), c.key).toBe(true);
    }
  });

  it('haptics: only touch phones that can, never with reduced motion', () => {
    const nav = { vibrate: vi.fn(() => true) } as unknown as Navigator;
    const mm = (on: string[]) => (q: string) => ({ matches: on.includes(q) });
    expect(canBuzz({ navigator: nav, matchMedia: mm(['(pointer: coarse)']) })).toBe(true);
    expect(canBuzz({ navigator: nav, matchMedia: mm(['(pointer: coarse)', '(prefers-reduced-motion: reduce)']) })).toBe(false);
    expect(canBuzz({ navigator: nav, matchMedia: mm([]) })).toBe(false);
    expect(canBuzz({ navigator: {} as Navigator, matchMedia: mm(['(pointer: coarse)']) })).toBe(false);
    expect(canBuzz(undefined)).toBe(false);
    // light taps (no long buzzes)
    for (const v of Object.values(BUZZ)) for (const ms of [v].flat()) expect(ms).toBeLessThanOrEqual(40);
    // no window in the test run: nothing happens
    expect(buzz('cheer')).toBe(false);
  });

  it('Saturn: a tap near a kororin on the floor makes it hop away from the finger; far ones and ones in the air stay', () => {
    const st = (h = 0) => ({ gx: 0, gz: 0, h, vh: 0, vgx: 0, vgz: 0, wv: 0 }) as unknown as FloorState;
    const near = st();
    expect(nudge(near, 30, 0, 100)).toBe(true);
    expect(near.vh).toBeGreaterThan(260);
    expect(near.vgx).toBeGreaterThan(0); // away from the finger (it is to the right of it)
    const far = st();
    expect(nudge(far, 200, 0, 100)).toBe(false);
    expect(far.vh).toBe(0);
    const air = st(20);
    expect(nudge(air, 10, 0, 100)).toBe(false);
    // the mouse passing close: a smaller hop
    const soft = st();
    nudge(soft, 30, 0, 100, true);
    expect(soft.vh).toBeLessThan(near.vh);
  });

  it('Neptune attract mode waits for the viewer to be idle before going through the games', () => {
    expect(ATTRACT_IDLE_MS).toBeGreaterThanOrEqual(6000);
    expect(ATTRACT_EVERY_MS).toBeGreaterThanOrEqual(3000);
  });
});
