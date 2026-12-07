import { describe, expect, it } from 'vitest';
import { marsSkyMotion, marsSpotBox } from './marsSky';
import { driftMotion, ROW_DRIFT_PX } from './motion';
import { harbourBox } from './mercury';
import { ALL_SCREENS, batiBox, stageSize, TOP_BAR_PX, uiScale } from './viewport';

type Box = { l: number; r: number; t: number; b: number };
const hits = (a: Box, b: Box, m = 0) => a.l - m < b.r && b.l - m < a.r && a.t - m < b.b && b.t - m < a.b;

/** client 2026-12-06 (「どの形のスマホでもいい感じに」): Mars and Mercury on every phone shape, upright and sideways */
describe('Mars and Mercury homes across every phone shape', () => {
  for (const [name, SW, SH] of ALL_SCREENS) {
    const { W, H } = stageSize(SW, SH);
    it(`Mars ${name} ${W}×${H}: no nearer rider over a farther face or name; faces under the top bar; names on screen`, () => {
      const px = Array.from({ length: 8 }, (_, i) => marsSpotBox(i, W, H)).map((b) => ({
        row: b.row,
        all: { l: b.l * W, r: b.r * W, t: b.t * H, b: b.b * H },
        face: { l: b.face.l * W, r: b.face.r * W, t: b.face.t * H, b: b.face.b * H },
        name: { l: b.name.l * W, r: b.name.r * W, t: b.name.t * H, b: b.name.b * H },
      }));
      for (const [i, a] of px.entries()) {
        // under the 火星 logo (top left) and the マイシアター pill (top right); the top middle is open sky
        const k = uiScale(W, H);
        if (a.face.l < 150 * k || a.face.r > W - 170 * k) expect(a.face.t, `${i} face under the bar`).toBeGreaterThanOrEqual(TOP_BAR_PX * k * 0.8);
        expect(a.name.b, `${i} name on screen`).toBeLessThanOrEqual(H);
        // client 2026-12-07: the {bati} button's corner stays clear of every rider and name (with the bob and drift)
        expect(hits(a.all, batiBox(W, H), 8), `${i} rider under the bati button`).toBe(false);
        expect(hits(a.name, batiBox(W, H), 8), `${i} name under the bati button`).toBe(false);
        for (const [j, b] of px.entries())
          if (i !== j && a.row > b.row) {
            expect(hits(a.all, b.face, 2), `${i} over face ${j}`).toBe(false);
            expect(hits(a.all, b.name), `${i} over name ${j}`).toBe(false);
          }
      }
    });
    it(`Mercury ${name} ${W}×${H}: every boat on screen`, () => {
      for (let i = 0; i < 8; i++) {
        const b = harbourBox(i, W, H);
        expect(b.l, `${i} left`).toBeGreaterThanOrEqual(-4);
        expect(b.r, `${i} right`).toBeLessThanOrEqual(W + 4);
        expect(b.b, `${i} bottom`).toBeLessThanOrEqual(H);
        // client 2026-12-07: and clear of the {bati} button's corner (the name tag on the hull too)
        expect(hits({ ...b, b: b.b + 6 }, batiBox(W, H), 7), `${i} boat under the bati button`).toBe(false);
      }
    });
  }
});

/**
 * client 2026-12-06 (audit H1): the home places its first figures on their spots on the very first frame, from the
 * measured screen (PlanetTemplateHome: spawn only once measured, the first ones put straight on cx/cy) — so on every
 * shape a first-frame figure is already inside the screen, never piled at a side and jumping later
 */
describe('first frame: the first figures are on their spots on every shape', () => {
  for (const [name, SW, SH] of ALL_SCREENS) {
    const { W, H } = stageSize(SW, SH);
    for (const [label, motion] of [['rows', driftMotion], ['Mars', marsSkyMotion()]] as const)
      it(`${label} ${name} ${W}×${H}`, () => {
        for (let slot = 0; slot < motion.max; slot++) {
          const b = motion.spawn(slot, slot, W, H);
          b.x = b.cx * W;
          b.y = b.cy * H;
          expect(b.x, `${slot} x`).toBeGreaterThan(0);
          expect(b.x, `${slot} x`).toBeLessThan(W);
          expect(b.y, `${slot} y`).toBeGreaterThan(0);
          expect(b.y, `${slot} y`).toBeLessThan(H);
          // one frame later it is still there (no pull back to a side)
          const x0 = b.x;
          motion.step(b, 1 / 60, W, H);
          expect(Math.abs(b.x - x0), `${slot} stays`).toBeLessThan(ROW_DRIFT_PX + 2);
        }
      });
  }
});
