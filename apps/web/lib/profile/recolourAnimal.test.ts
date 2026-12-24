import { describe, expect, it } from 'vitest';
import { MEMBER_COLORS, MEMBER_COLOR_IDS } from '@/lib/planet/memberColor';
import { PROFILE_ANIMAL_IDS, REGION_NAMES, TINT_REGIONS } from './defaultProfile';
import { PROFILE_COMBO_IDS, basePalette, paletteFor, parseComboId } from './palettes';
import { recolourAnimal, recolourAnimalPixels, regionIdsFromRgba, rgbToOklab, statsOf, tintsOf } from './recolourAnimal';
// @ts-expect-error plain .mjs shared with the command line tool (pure maths, no sharp)
import * as S from '../../../../scripts/profile/recolour-core.mjs';
// @ts-expect-error plain .mjs data readers shared with the command line tool
import * as D from '../../../../scripts/profile/palette-data.mjs';

/** a deterministic synthetic "animal": a shaded gradient per region block, every region id present, a dark outline column, some fixed pixels */
const W = 64, H = 48;
function sample() {
  const rgba = new Uint8ClampedArray(W * H * 4); const labels = new Uint8Array(W * H);
  let s = 12345; const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x; const k = Math.floor(x / 8) % 9; labels[p] = y < 4 ? 0 : k; // 8 blocks wide, ids 0..8, top rows fixed
    const t = y / H; const n = rnd() * 0.06;
    const base = [200 - 90 * t, 190 - 60 * t + 20 * (k % 3), 120 + 80 * t] as const;
    rgba[p * 4] = Math.min(255, Math.max(0, base[0] + 255 * n)); rgba[p * 4 + 1] = Math.min(255, Math.max(0, base[1] + 255 * n)); rgba[p * 4 + 2] = Math.min(255, Math.max(0, base[2] + 255 * n)); rgba[p * 4 + 3] = 255;
    if (x % 16 === 0) { rgba[p * 4] = 70; rgba[p * 4 + 1] = 40; rgba[p * 4 + 2] = 30; } // dark outline column
  }
  return { rgba, labels };
}
const stats = (): ({ L: number; C: number; h: number } | null)[] => [null, ...Array.from({ length: 8 }, (_, i) => ({ L: 0.7 + i * 0.01, C: 0.08, h: 110 + i * 3 }))];

describe('default profile recolour', () => {
  it('matches scripts/profile/recolour-core.mjs pixel for pixel (every colour, a real animal palette + stats)', () => {
    const { rgba, labels } = sample();
    for (const colour of ['sakura', 'tamago', 'wakaba', 'ruri'] as const) {
      const ts = recolourAnimalPixels(rgba, W, H, labels, statsOf('dog'), tintsOf('dog', colour));
      const js = S.recolourPixels(rgba, W, H, labels, D.statsArray('dog'), D.tintsFor('dog', colour));
      expect(Array.from(ts)).toEqual(Array.from(js as Uint8ClampedArray));
    }
    for (const colour of ['coral', 'tamago', 'ruri'] as const) { // hamster (8th animal, replaced the mouse): real stats + palette (coral has an override)
      const ts = recolourAnimalPixels(rgba, W, H, labels, statsOf('hamster'), tintsOf('hamster', colour));
      const js = S.recolourPixels(rgba, W, H, labels, D.statsArray('hamster'), D.tintsFor('hamster', colour));
      expect(Array.from(ts)).toEqual(Array.from(js as Uint8ClampedArray));
    }
    const ts2 = recolourAnimalPixels(rgba, W, H, labels, stats(), tintsOf('cat', 'mint'));
    const js2 = S.recolourPixels(rgba, W, H, labels, stats(), D.tintsFor('cat', 'mint'));
    expect(Array.from(ts2)).toEqual(Array.from(js2 as Uint8ClampedArray));
  });
  it('script and runtime read the same merged palette for all 64 combos', () => {
    for (const a of PROFILE_ANIMAL_IDS) for (const c of MEMBER_COLOR_IDS) {
      const ts = tintsOf(a, c); const js = D.tintsFor(a, c);
      expect(ts).toEqual(js);
    }
  });
  it('fixed pixels and alpha are untouched; deterministic', () => {
    const { rgba, labels } = sample();
    const a = recolourAnimalPixels(rgba, W, H, labels, statsOf('rabbit'), tintsOf('rabbit', 'ruri')); const b = recolourAnimalPixels(rgba, W, H, labels, statsOf('rabbit'), tintsOf('rabbit', 'ruri'));
    expect(Array.from(a)).toEqual(Array.from(b));
    for (let p = 0; p < W * H; p++) {
      expect(a[p * 4 + 3]).toBe(255);
      // a fixed pixel whose 5x5 neighbourhood holds no tinted region stays bit-exact (rows 0..1 are 2+ px away from the first tinted row)
      if (p < W * 2) for (let i = 0; i < 3; i++) expect(a[p * 4 + i]).toBe(rgba[p * 4 + i]);
    }
  });
  it('moves a region mean to the tint lightness and keeps its shading', () => {
    const w = 40, h = 40; const rgba = new Uint8ClampedArray(w * h * 4); const labels = new Uint8Array(w * h).fill(1);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = 150 + y * 2; const p = y * w + x; rgba[p * 4] = v; rgba[p * 4 + 1] = v + 10; rgba[p * 4 + 2] = v - 30; rgba[p * 4 + 3] = 255; }
    const src = Array.from({ length: h }, (_, y) => rgbToOklab(rgba[(y * w) * 4], rgba[(y * w) * 4 + 1], rgba[(y * w) * 4 + 2])[0]);
    const mean = src.reduce((s, v) => s + v, 0) / h; const st = [null, { L: mean, C: 0.06, h: 100 }, ...Array(7).fill(null)];
    const tint = { L: 0.78, C: 0.1, h: 20 }; const tn = [null, tint, ...Array(7).fill(null)];
    const out = recolourAnimalPixels(rgba, w, h, labels, st, tn);
    const Ls = Array.from({ length: h }, (_, y) => rgbToOklab(out[(y * w + 20) * 4], out[(y * w + 20) * 4 + 1], out[(y * w + 20) * 4 + 2])[0]);
    const m = Ls.slice(4, h - 4).reduce((s, v) => s + v, 0) / (h - 8);
    expect(Math.abs(m - tint.L)).toBeLessThan(0.04);
    expect(Ls[h - 6]).toBeGreaterThan(Ls[6] + 0.05); // the gradient survives
  });
  it('recolourAnimal / regionIdsFromRgba plumbing', () => {
    const rgba = new Uint8ClampedArray(4 * 4 * 4); for (let p = 0; p < 16; p++) { rgba[p * 4] = 20 + 26 * (p % 9); rgba[p * 4 + 3] = 255; }
    expect(Array.from(regionIdsFromRgba(rgba, 4, 4))).toEqual(Array.from({ length: 16 }, (_, p) => p % 9));
    const px = new Uint8ClampedArray(4 * 4 * 4).fill(200); const out = recolourAnimal('wolf', 'fuji', px, 4, 4, new Uint8Array(16));
    expect(Array.from(out)).toEqual(Array.from(px)); // no tinted region -> identical
  });
});

describe('default profile palettes', () => {
  it('64 combos, ids parse back', () => {
    expect(PROFILE_COMBO_IDS).toHaveLength(64);
    for (const id of PROFILE_COMBO_IDS) { const p = parseComboId(id); expect(p).not.toBeNull(); expect(`${p!.animal}-${p!.colour}`).toBe(id); }
    expect(parseComboId('fox-sakura')).toBeNull();
  });
  it('every colour has every tint region, hue of the robe = the member colour hue, all values sane', () => {
    for (const c of MEMBER_COLOR_IDS) {
      const pal = basePalette(c); const robe = pal.robe;
      const { L, a, b } = (() => { const n = parseInt(MEMBER_COLORS[c].hex.slice(1), 16); const [l, aa, bb] = rgbToOklab((n >> 16) & 255, (n >> 8) & 255, n & 255); return { L: l, a: aa, b: bb }; })();
      const h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
      expect(Math.abs(robe.h - h)).toBeLessThan(0.5); expect(Math.abs(robe.L - L)).toBeLessThan(0.01);
      for (const r of TINT_REGIONS) { const t = pal[r]; expect(t.L).toBeGreaterThan(0.5); expect(t.L).toBeLessThan(0.97); expect(t.C).toBeGreaterThan(0.03); expect(t.C).toBeLessThan(0.2); }
    }
  });
  it('overrides merge over the base palette', () => {
    const p = paletteFor('sheep', 'coral'); const base = basePalette('coral');
    expect(p.robe.h).toBe(52); expect(p.robe.h).not.toBeCloseTo(base.robe.h, 1); // sheep:coral is overridden
    for (const r of TINT_REGIONS.filter((x) => x !== 'robe' && x !== 'boot')) expect(p[r]).toEqual(base[r]);
    expect(paletteFor('dog', 'coral')).toEqual(base);
    expect(REGION_NAMES[0]).toBe('fixed');
  });
});
