import { describe, expect, it } from 'vitest';
import { coverOf, isWide, onScreen } from '@/lib/acHome/layout';
import { AC_STAGES, type AcPlace } from '@/lib/acHome/stages';
import { SKY_SPOT, SKY_SPRITE } from './config';

// client 2026-12-16 (design/spec/home-layout.md): the sky planet's tap area is on the screen in the top band; the three
// homes with no planet to touch get a picker globe drawn there
const SIZES = [
  [393, 852],
  [375, 667],
  [820, 1180],
  [1180, 820],
] as const;

describe('the sky planet spot of each home', () => {
  it('the three homes without a touchable planet draw a picker globe at the spot', () => {
    expect(Object.keys(SKY_SPRITE).sort()).toEqual(['neptune', 'pluto', 'venus']);
  });
  it('the drawn globes are fully inside the screen, in the top band, on every size', () => {
    for (const p of Object.keys(SKY_SPRITE) as AcPlace[]) {
      const st = AC_STAGES[p]!;
      const sp = SKY_SPOT[p];
      for (const [W, H] of SIZES) {
        const c = coverOf(st, W, H);
        const [x, y] = onScreen(c, st, [sp.cx, sp.cy]);
        const r = SKY_SPRITE[p]!.r * st.iw * c.s;
        const label = `${p} ${W}x${H}${isWide(W, H) ? ' wide' : ''}`;
        expect(x - r, label).toBeGreaterThanOrEqual(0);
        expect(x + r, label).toBeLessThanOrEqual(W);
        expect(y - r, label).toBeGreaterThan(H * 0.05);
        expect(y + r, label).toBeLessThan(H * 0.4);
      }
    }
  });
});
