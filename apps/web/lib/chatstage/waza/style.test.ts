import { describe, expect, it } from 'vitest';
import { NECK_Y, NORMAL, PRODUCT_STYLE_IDS, STYLES, STYLE_BY_ID, STYLE_RANGE, TEST_STYLE_IDS, clampStyle, lerpStyle, resolveStyle, scaleOf, styleIds, topOf, warpPoint } from './style';

describe('style morphs', () => {
  it('product has only ふつう; the test flag adds six styles', () => {
    expect(PRODUCT_STYLE_IDS).toEqual(['futsuu']); expect(TEST_STYLE_IDS.length).toBe(7); expect(TEST_STYLE_IDS.slice(1).map((i) => STYLE_BY_ID[i].ja)).toEqual(['7頭身', 'ちび', 'でか', 'ちっちゃ', 'ふとい', 'ムキムキ']);
    expect(styleIds(false)).toEqual(['futsuu']); for (const s of STYLES) expect(s.test).toBe(s.id !== 'futsuu');
  });
  it('an unknown / test style without the flag falls back to ふつう (old clients)', () => {
    expect(resolveStyle('muki').id).toBe('futsuu'); expect(resolveStyle('nope', true).id).toBe('futsuu'); expect(resolveStyle(undefined).id).toBe('futsuu'); expect(resolveStyle('muki', true).id).toBe('muki');
  });
  it('every style is inside the clamp ranges, and clamping keeps garbage in range', () => {
    for (const s of STYLES) { expect(clampStyle(s.params)).toEqual(s.params); for (const k of Object.keys(STYLE_RANGE) as (keyof typeof NORMAL)[]) { expect(s.params[k]).toBeGreaterThanOrEqual(STYLE_RANGE[k][0]); expect(s.params[k]).toBeLessThanOrEqual(STYLE_RANGE[k][1]); } }
    const g = clampStyle({ head: 99, bodyH: -3, bodyW: NaN, bodyD: 0, shoulder: 5, legW: Infinity, size: 9 }); expect(g.head).toBe(1.5); expect(g.bodyH).toBe(0.6); expect(g.bodyW).toBe(1); expect(g.shoulder).toBe(0.8); expect(g.size).toBe(1.2);
  });
  it('the normal style is the identity', () => { for (const p of [[0, 0, 0], [0.2, 0.5, 0.1], [0.1, 0.9, 0.2], [0, 1, 0]] as [number, number, number][]) { const q = warpPoint(p, NORMAL); for (let i = 0; i < 3; i++) expect(q[i]).toBeCloseTo(p[i], 6); } });
  it('the feet stay on the ground in every style (y = 0 maps to 0) and nothing goes under it', () => {
    for (const s of STYLES) for (let x = -0.3; x <= 0.3; x += 0.1) for (let y = 0; y <= 1; y += 0.02) expect(warpPoint([x, y, 0.1], s.params)[1], s.id).toBeGreaterThanOrEqual(-1e-9);
    for (const s of STYLES) expect(warpPoint([0.2, 0, 0], s.params)[1]).toBeCloseTo(0, 9);
  });
  it('the head is only ever scaled uniformly: face distances keep their ratio (no distortion of the face, glasses, mouth)', () => {
    for (const s of STYLES) { const a = warpPoint([-0.1, 0.8, 0.2], s.params), b = warpPoint([0.1, 0.8, 0.2], s.params), c = warpPoint([0, 0.7, 0.2], s.params), d = warpPoint([0, 0.9, 0.2], s.params);
      const dx = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), dy = Math.hypot(d[0] - c[0], d[1] - c[1], d[2] - c[2]); expect(dx / 0.2, s.id).toBeCloseTo(s.params.head, 5); expect(dy / 0.2, s.id).toBeCloseTo(s.params.head, 5); }
  });
  it('the neck joins: head and body bands meet without a gap (continuity across the blend band)', () => {
    for (const s of STYLES) { let prev = warpPoint([0.1, 0.4, 0.05], s.params); for (let y = 0.4; y <= 0.8; y += 0.005) { const q = warpPoint([0.1, y, 0.05], s.params); expect(Math.hypot(q[0] - prev[0], q[1] - prev[1], q[2] - prev[2]), `${s.id}@${y.toFixed(3)}`).toBeLessThan(0.05); prev = q; } }
  });
  it('the final figure is `size` tall whatever its proportions, and stays on the stage', () => {
    for (const s of STYLES) { const top = warpPoint([0, 1, 0], s.params)[1] * scaleOf(s.params); expect(top, s.id).toBeCloseTo(s.params.size, 6); expect(top).toBeLessThan(1.25); expect(top).toBeGreaterThan(0.6); }
    expect(topOf(STYLE_BY_ID.nanatou.params)).toBeGreaterThan(1.1); expect(scaleOf(STYLE_BY_ID.nanatou.params)).toBeLessThan(1); // taller proportions are shrunk to the same height
  });
  it('7頭身 has a small head, ちび a big one, ムキムキ broad shoulders', () => {
    expect(STYLE_BY_ID.nanatou.params.head).toBeLessThan(0.8); expect(STYLE_BY_ID.chibi.params.head).toBeGreaterThan(1.2); const sh = (id: string) => Math.abs(warpPoint([0.2, NECK_Y * 0.78, 0], STYLE_BY_ID[id].params)[0]); expect(sh('muki')).toBeGreaterThan(sh('futsuu') * 1.35);
  });
  it('head pose rotates only the head band (the feet do not move)', () => {
    const h = { pitch: 0.5, yaw: 0.4, roll: 0.3 }; expect(warpPoint([0.1, 0.1, 0.05], NORMAL, h)).toEqual(warpPoint([0.1, 0.1, 0.05], NORMAL)); const a = warpPoint([0, 0.75, 0.2], NORMAL), b = warpPoint([0, 0.75, 0.2], NORMAL, h); expect(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])).toBeGreaterThan(0.05);
    const dn = warpPoint([0, 0.75, 0.2], NORMAL, { pitch: 0.5, yaw: 0, roll: 0 }); expect(dn[1]).toBeLessThan(0.75); // head pitch + = the face goes down
  });
  it('lerpStyle blends', () => { const m = lerpStyle(NORMAL, STYLE_BY_ID.chibi.params, 0.5); expect(m.head).toBeCloseTo(1.175, 6); });
});
