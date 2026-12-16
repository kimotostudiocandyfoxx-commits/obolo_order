import { describe, expect, it } from 'vitest';
import { bellScale, designFor, makeJelly, squeeze, step, TENT_POINTS, type JellyDef } from './jelly';

const DEF: JellyDef = {
  id: 't',
  ja: 'テスト',
  src: 't.webp',
  lit: 't-lit.webp',
  w: 400,
  h: 600,
  bell: [100, 40, 200, 140],
  rim: { cx: 200, cy: 60, rx: 95, ry: 22 },
  tat: 't-tents.webp',
  tents: [
    { r: [0, 0, 30, 380], at: [130, 150] },
    { r: [34, 0, 30, 380], at: [185, 150] },
    { r: [68, 0, 30, 380], at: [240, 150] },
  ],
};

describe('水星のクラゲ: the pulse, the push, the tentacles', () => {
  it('the squeeze contracts quickly, releases, over-relaxes a little and comes back to rest', () => {
    expect(squeeze(0)).toBeCloseTo(0, 5);
    expect(squeeze(0.17)).toBeCloseTo(1, 5);
    expect(squeeze(0.66)).toBeLessThan(0);
    expect(squeeze(0.999)).toBeGreaterThan(-0.02);
  });
  it('the bell keeps its volume: narrower means taller', () => {
    const b = bellScale(1);
    expect(b.sx).toBeLessThan(1);
    expect(b.sy).toBeGreaterThan(1);
    expect(b.sx * b.sy).toBeGreaterThan(0.95);
  });
  it('a member always gets the same design', () => {
    expect(designFor('m3', 5)).toBe(designFor('m3', 5));
    expect(designFor('m3', 5)).toBeLessThan(5);
  });
  it('it swims up when the bell closes, the tentacles stay their length and hang below', () => {
    const st = makeJelly(DEF, 0, 1, 200, 300, 0.5);
    const y0 = st.y;
    let minY = y0;
    for (let i = 0; i < 240; i++) {
      step(DEF, st, i / 60, 1 / 60);
      minY = Math.min(minY, st.y);
    }
    expect(minY).toBeLessThan(y0 - 1);
    expect(st.tents).toHaveLength(3);
    for (const ch of st.tents) {
      expect(ch).toHaveLength(TENT_POINTS);
      expect(ch[ch.length - 1].y).toBeGreaterThan(ch[0].y);
      const seg = (380 * 0.5) / (TENT_POINTS - 1);
      for (let j = 1; j < ch.length; j++) expect(Math.hypot(ch[j].x - ch[j - 1].x, ch[j].y - ch[j - 1].y)).toBeLessThan(seg * 1.25);
    }
  });
  it('a tap squeezes it and turns it round, then it settles', () => {
    const st = makeJelly(DEF, 0, 2, 200, 300, 0.5);
    st.tapAt = 0;
    let minTurn = 1;
    for (let i = 0; i < 180; i++) {
      step(DEF, st, i / 60, 1 / 60);
      minTurn = Math.min(minTurn, st.turn);
    }
    expect(minTurn).toBeLessThan(-0.9);
    expect(st.turn).toBeCloseTo(1, 2);
  });
  it('reduced motion: it stays put', () => {
    const st = makeJelly(DEF, 0, 3, 200, 300, 0.5);
    for (let i = 0; i < 60; i++) step(DEF, st, i / 60, 1 / 60, { still: true });
    expect(st.x).toBe(200);
    expect(st.y).toBe(300);
  });
});
