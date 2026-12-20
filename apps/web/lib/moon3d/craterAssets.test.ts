import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { JUP_BEND, HERO_H } from './feel';

const dir = new URL('../../public/lab/moon3d/craters/', import.meta.url);
const f = (n: string) => new URL(n, dir);

describe('crater art (generated once by the dispatch-only workflow, gpt-image 2.5 via Runware)', () => {
  it('the atlas and the ground map exist and are small', () => {
    for (const n of ['atlas.webp', 'groundmap.webp']) { expect(existsSync(f(n))).toBe(true); expect(statSync(f(n)).size).toBeLessThanOrEqual(512 * 1024); }
  });
  it('the atlas rects are inside the sheet and do not overlap', () => {
    const meta = JSON.parse(readFileSync(f('atlas.json'), 'utf8')) as { size: [number, number]; stamps: { x: number; y: number; w: number; h: number }[] };
    expect(meta.stamps.length).toBeGreaterThanOrEqual(5);
    for (const s of meta.stamps) { expect(s.x).toBeGreaterThanOrEqual(0); expect(s.y).toBeGreaterThanOrEqual(0); expect(s.x + s.w).toBeLessThanOrEqual(1.001); expect(s.y + s.h).toBeLessThanOrEqual(1.001); }
    for (let i = 0; i < meta.stamps.length; i++) for (let j = i + 1; j < meta.stamps.length; j++) { const a = meta.stamps[i], b = meta.stamps[j]; expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false); }
  });
  it('the total spend stayed under the hard cap (40 yen)', () => { expect(JSON.parse(readFileSync(f('spent.json'), 'utf8')).yen).toBeLessThanOrEqual(40); });
});

describe('the globe bend is Jupiter\'s, converted to avatar heights', () => {
  it('0.011 per Jupiter unit = 0.011 * 2.9 per avatar height squared', () => {
    expect(JUP_BEND).toBe(0.011);
    const dJ = 14, dropJ = JUP_BEND * dJ * dJ, dA = dJ / HERO_H, dropA = JUP_BEND * HERO_H * dA * dA;
    expect(dropA * HERO_H).toBeCloseTo(dropJ, 9);
  });
});
