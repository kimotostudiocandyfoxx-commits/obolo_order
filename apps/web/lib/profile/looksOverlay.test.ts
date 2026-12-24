import { describe, expect, it } from 'vitest';
import { PROFILE_ANIMAL_IDS } from './defaultProfile';
import { tintsOf } from './recolourAnimal';
import { LOOK_IDS, LOOK_JA, LOOK_SPRITE_NAMES, LOOK_SPRITE_PPU, anchorOf, applyLook, layersOf, placementsFor, type Sprite } from './looksOverlay';
// @ts-expect-error plain .mjs shared with the command line tool (pure maths, no sharp)
import * as C from '../../../../scripts/profile/looks-core.mjs';

const W = 1024, H = 1536;
/** a flat cream "animal" with some texture so a composite is visible everywhere */
function base() {
  const px = new Uint8ClampedArray(W * H * 4); let s = 7; const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
  for (let p = 0; p < W * H; p++) { px[p * 4] = 235 + rnd() * 10; px[p * 4 + 1] = 215 + rnd() * 10; px[p * 4 + 2] = 190 + rnd() * 10; px[p * 4 + 3] = 255; }
  return px;
}
/** deterministic synthetic sprites: an off-centre blob with a soft edge (so mirror / rotation / scale all matter), sizes like the real ones */
function sprites(): Record<string, Sprite> {
  const out: Record<string, Sprite> = {}; let n = 0;
  for (const name of LOOK_SPRITE_NAMES) {
    const size = name === 'blush' || name.startsWith('flower') ? 240 : name.startsWith('ribbon') ? 256 : 480; const data = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - size * (0.4 + 0.05 * n), y - size * 0.45); const a = Math.max(0, 1 - d / (size * 0.22));
      const q = (y * size + x) * 4; data[q] = 60 + ((x * 3) % 190); data[q + 1] = 90 + ((y * 5) % 140); data[q + 2] = 120; data[q + 3] = Math.round(a * 255);
    }
    out[name] = { w: size, h: size, data }; n++;
  }
  return out;
}

describe('looks overlay', () => {
  it('three looks with Japanese names; normal = no layers, soft has lashes and no brow, bold has brow and no lash', () => {
    expect(LOOK_IDS).toEqual(['soft', 'normal', 'bold']);
    expect(LOOK_JA).toEqual({ soft: 'ふんわり', normal: 'ふつう', bold: 'きりっと' });
    expect(layersOf('normal')).toEqual([]);
    expect(layersOf('soft').map((l) => l.sprite)).toContain('lash'); expect(layersOf('soft').map((l) => l.sprite)).not.toContain('brow');
    expect(layersOf('bold').map((l) => l.sprite)).toContain('brow'); expect(layersOf('bold').map((l) => l.sprite)).not.toContain('lash');
    for (const look of LOOK_IDS) for (const l of layersOf(look)) for (const kind of ['flower', 'ribbon']) expect(LOOK_SPRITE_NAMES).toContain(l.sprite.replace('accent', kind));
  });
  it('anchors: lenses level-ish and inside the picture, accent inside the picture, cat blush is the faintest', () => {
    for (const a of PROFILE_ANIMAL_IDS) {
      const an = anchorOf(a); expect(an.lensL.cx).toBeLessThan(an.lensR.cx); expect(Math.abs(an.lensL.cy - an.lensR.cy)).toBeLessThan(0.15 * an.r * 2);
      expect(an.r).toBeGreaterThan(30); expect(an.r).toBeLessThan(70);
      for (const p of placementsFor(an, [...layersOf('soft'), ...layersOf('bold')])) { expect(p.cx).toBeGreaterThan(0); expect(p.cx).toBeLessThan(W); expect(p.cy).toBeGreaterThan(0); expect(p.cy).toBeLessThan(H * 0.5); }
    }
    expect(anchorOf('cat').blushStrength).toBeLessThan(0.5);
  });
  it('matches scripts/profile/looks-core.mjs pixel for pixel (8 animals x 3 looks, tinted accents)', () => {
    const b = base(); const sp = sprites();
    for (const a of PROFILE_ANIMAL_IDS) for (const look of LOOK_IDS) {
      const tints = tintsOf(a, 'sakura'); const byName: Record<string, { L: number; C: number; h: number }> = {};
      ['fixed', 'robe', 'trim', 'boot', 'ear', 'forehead', 'cheek', 'blush', 'tail'].forEach((n, i) => { if (tints[i]) byName[n] = tints[i]!; });
      const ts = applyLook(a, look, b, W, H, sp, byName);
      const js = C.compositePlacements(b, W, H, C.placementsFor(anchorOf(a), layersOf(look)), sp, LOOK_SPRITE_PPU, byName) as Uint8ClampedArray;
      expect(Buffer.from(ts.buffer).equals(Buffer.from(js.buffer))).toBe(true);
    }
  });
  it('normal returns the base unchanged; soft / bold only touch the head area and leave the alpha alone', () => {
    const b = base(); const sp = sprites(); const t = { boot: { L: 0.8, C: 0.1, h: 20 } };
    expect(Buffer.from(applyLook('dog', 'normal', b, W, H, sp, t).buffer).equals(Buffer.from(b.buffer))).toBe(true);
    for (const look of ['soft', 'bold'] as const) {
      const o = applyLook('wolf', look, b, W, H, sp, t); let changed = 0, minY = H, maxY = 0, alphaOk = true;
      for (let p = 0; p < W * H; p++) { if (o[p * 4 + 3] !== 255) alphaOk = false; if (o[p * 4] !== b[p * 4] || o[p * 4 + 1] !== b[p * 4 + 1]) { changed++; const y = (p / W) | 0; if (y < minY) minY = y; if (y > maxY) maxY = y; } }
      expect(alphaOk).toBe(true); expect(changed).toBeGreaterThan(500); expect(maxY).toBeLessThan(700); expect(minY).toBeGreaterThan(150);
    }
  });
  it('right lens is the mirror of the left (symmetric sprite -> symmetric result about the lens midpoint, level lenses)', () => {
    const sp: Record<string, Sprite> = { brow: { w: 4, h: 4, data: new Uint8ClampedArray(64).map((_, i) => (i % 4 === 3 ? 255 : i % 4 === 0 ? 10 : 20)) } };
    const an = { lensL: { cx: 400, cy: 400 }, lensR: { cx: 600, cy: 400 }, r: 50, accent: { kind: 'flower' as const, dx: 0, dy: 0, s: 1 } };
    const pl = placementsFor(an, [{ sprite: 'brow', anchor: 'lens' }]); expect(pl).toHaveLength(2); expect(pl[1].mirror).toBe(true);
    expect(pl[0].cx + pl[1].cx).toBe(1000);
  });
});
