import { describe, expect, it } from 'vitest';
import { PROFILE_ANIMAL_IDS } from './defaultProfile';
import { tintsOf } from './recolourAnimal';
import { LOOK_IDS, LOOK_JA, LOOK_SPRITE_NAMES, LOOK_SPRITE_PPU, anchorOf, applyLook, eraseLashes, fixesOf, layersOf, lookTints, placementsFor, recolourTintsFor, type Sprite } from './looksOverlay';
// @ts-expect-error plain .mjs shared with the command line tool (pure maths, no sharp)
import * as C from '../../../../scripts/profile/looks-core.mjs';

const W = 1024, H = 1536;
/** a flat cream "animal" with some texture so a composite is visible everywhere; with dark glass discs and dark "lash" strokes beside every lens so eraseLashes has work to do */
function base() {
  const px = new Uint8ClampedArray(W * H * 4); let s = 7; const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
  for (let p = 0; p < W * H; p++) { px[p * 4] = 235 + rnd() * 10; px[p * 4 + 1] = 215 + rnd() * 10; px[p * 4 + 2] = 190 + rnd() * 10; px[p * 4 + 3] = 255; }
  for (const a of PROFILE_ANIMAL_IDS) {
    const an = anchorOf(a);
    for (const [side, l] of [[-1, an.lensL], [1, an.lensR]] as const) {
      for (let y = Math.floor(l.cy - an.r); y <= l.cy + an.r; y++) for (let x = Math.floor(l.cx - an.r); x <= l.cx + an.r; x++) if (Math.hypot(x - l.cx, y - l.cy) <= an.r) { const q = (y * W + x) * 4; px[q] = 40; px[q + 1] = 30; px[q + 2] = 28; }
      for (let k = 0; k < 3; k++) for (let t = 0; t < 40; t++) { const x = Math.round(l.cx + side * (1.4 * an.r + t * 0.8)), y = Math.round(l.cy - (0.5 + 0.35 * k) * an.r - t * 0.5); const q = (y * W + x) * 4; px[q] = 70; px[q + 1] = 40; px[q + 2] = 30; }
    }
  }
  return px;
}
/** deterministic synthetic sprites: an off-centre blob with a soft edge (so mirror / rotation / scale all matter), sizes like the real ones */
function sprites(): Record<string, Sprite> {
  const out: Record<string, Sprite> = {}; let n = 0;
  for (const name of LOOK_SPRITE_NAMES) {
    const size = name === 'blush' || name === 'swirl' ? 240 : 480; const data = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - size * (0.4 + 0.05 * n), y - size * 0.45); const a = Math.max(0, 1 - d / (size * 0.22));
      const q = (y * size + x) * 4; data[q] = 60 + ((x * 3) % 190); data[q + 1] = 90 + ((y * 5) % 140); data[q + 2] = 120; data[q + 3] = Math.round(a * 255);
    }
    out[name] = { w: size, h: size, data }; n++;
  }
  return out;
}

describe('looks overlay', () => {
  it('three looks with Japanese names; normal = no layers, soft = lashes + blush only (no flower / ribbon), bold = brow + swirl cheeks (no lash, no temple marks)', () => {
    expect(LOOK_IDS).toEqual(['soft', 'normal', 'bold']);
    expect(LOOK_JA).toEqual({ soft: 'ふんわり', normal: 'ふつう', bold: 'きりっと' });
    expect(layersOf('normal')).toEqual([]);
    expect(layersOf('soft').map((l) => l.sprite)).toContain('lash'); expect(layersOf('soft').map((l) => l.sprite)).not.toContain('brow');
    expect(layersOf('bold').map((l) => l.sprite)).toContain('brow'); expect(layersOf('bold').map((l) => l.sprite)).not.toContain('lash');
    expect(layersOf('bold').map((l) => l.sprite)).toContain('swirl'); expect(layersOf('bold').map((l) => l.sprite)).not.toContain('temple');
    expect(layersOf('soft').map((l) => l.sprite).sort()).toEqual(['blush', 'lash']);
    for (const look of LOOK_IDS) for (const l of layersOf(look)) expect(LOOK_SPRITE_NAMES).toContain(l.sprite);
    expect(LOOK_SPRITE_NAMES.sort()).toEqual(['blush', 'brow', 'lash', 'swirl']);
  });
  it('cheeks per look: soft = pink blush, normal = none, bold = swirl for the suited animals and none for the rest; painted lashes are removed in every look', () => {
    expect(fixesOf('soft')).toEqual({ lashOff: true }); expect(fixesOf('normal')).toEqual({ blushOff: true, lashOff: true }); expect(fixesOf('bold')).toEqual({ blushOff: true, lashOff: true });
    const swirled = PROFILE_ANIMAL_IDS.filter((a) => anchorOf(a).swirl); expect(swirled).toEqual(['dog', 'rabbit', 'sheep', 'hamster', 'koala']);
    for (const a of PROFILE_ANIMAL_IDS) {
      const an = anchorOf(a); const sw = placementsFor(an, layersOf('bold')).filter((p) => p.sprite === 'swirl');
      expect(sw).toHaveLength(an.swirl ? 2 : 0);
      if (an.swirl) { expect(sw[0].mirror).toBe(false); expect(sw[1].mirror).toBe(true); expect(sw[0].cx).toBeLessThan(sw[1].cx); expect(sw[0].scale).toBeCloseTo(0.55 * an.r, 5); }
      expect(placementsFor(an, layersOf('normal'))).toHaveLength(0);
      expect(placementsFor(an, layersOf('soft')).filter((p) => p.sprite === 'blush')).toHaveLength(2);
      expect(placementsFor(an, layersOf('bold')).filter((p) => p.sprite === 'blush')).toHaveLength(0);
    }
    expect(PROFILE_ANIMAL_IDS.filter((a) => anchorOf(a).paintedLash).sort()).toEqual(['cat', 'deer', 'koala', 'rabbit']);
  });
  it('blushOff: the blush region (id 7) is recoloured to the fur colour, everything else is untouched; soft keeps the palette blush', () => {
    const tints = tintsOf('dog', 'sakura');
    expect(recolourTintsFor('dog', 'soft', tints)).toBe(tints);
    for (const look of ['normal', 'bold'] as const) {
      const t = recolourTintsFor('dog', look, tints); const f = anchorOf('dog').blushFur!;
      expect(t[7]).toEqual({ L: f.L, C: f.C, h: f.h }); t.forEach((x, i) => { if (i !== 7) expect(x).toBe(tints[i]); });
    }
    expect(recolourTintsFor('wolf', 'bold', tintsOf('wolf', 'sakura'))).toEqual(tintsOf('wolf', 'sakura'));
  });
  it('eraseLashes only touches animals with painted lashes and only pixels beside the lenses; the strokes get lighter', () => {
    const b = base();
    for (const a of PROFILE_ANIMAL_IDS) {
      const an = anchorOf(a); const o = eraseLashes(b, W, H, an);
      if (!an.paintedLash) { expect(Buffer.from(o.buffer).equals(Buffer.from(b.buffer))).toBe(true); continue; }
      let changed = 0; for (let p = 0; p < W * H; p++) if (o[p * 4] !== b[p * 4]) changed++;
      expect(changed).toBeGreaterThan(20); expect(changed).toBeLessThan(40000);
    }
  });
  it('anchors: lenses level-ish and inside the picture, every placement inside the head area, cat blush is the faintest', () => {
    for (const a of PROFILE_ANIMAL_IDS) {
      const an = anchorOf(a); expect(an.lensL.cx).toBeLessThan(an.lensR.cx); expect(Math.abs(an.lensL.cy - an.lensR.cy)).toBeLessThan(0.15 * an.r * 2);
      expect(an.r).toBeGreaterThan(30); expect(an.r).toBeLessThan(70);
      for (const p of placementsFor(an, [...layersOf('soft'), ...layersOf('bold')])) { expect(p.cx).toBeGreaterThan(0); expect(p.cx).toBeLessThan(W); expect(p.cy).toBeGreaterThan(0); expect(p.cy).toBeLessThan(H * 0.5); }
    }
    expect(anchorOf('cat').blushStrength).toBeLessThan(0.5);
  });
  it('matches scripts/profile/looks-core.mjs pixel for pixel (8 animals x 3 looks: lash removal, blush-off tints, lashes, brows, swirl marks tinted by the palette)', () => {
    const b = base(); const sp = sprites();
    for (const a of PROFILE_ANIMAL_IDS) for (const look of LOOK_IDS) {
      const tints = tintsOf(a, 'sakura'); const byName: Record<string, { L: number; C: number; h: number }> = {};
      ['fixed', 'robe', 'trim', 'boot', 'ear', 'forehead', 'cheek', 'blush', 'tail'].forEach((n, i) => { if (tints[i]) byName[n] = tints[i]!; });
      const ts = applyLook(a, look, b, W, H, sp, byName);
      const fix = fixesOf(look); const jsBase = fix.lashOff ? (C.eraseLashes(b, W, H, anchorOf(a)) as Uint8ClampedArray) : b;
      const js = C.compositePlacements(jsBase, W, H, C.placementsFor(anchorOf(a), layersOf(look)), sp, LOOK_SPRITE_PPU, byName) as Uint8ClampedArray;
      expect(Buffer.from(ts.buffer).equals(Buffer.from(js.buffer))).toBe(true);
      expect(recolourTintsFor(a, look, tints)).toEqual(C.lookTints(anchorOf(a), fix, tints)); expect(lookTints(anchorOf(a), fix, tints)).toEqual(C.lookTints(anchorOf(a), fix, tints));
    }
  });
  it('normal adds no layer (the base unchanged for animals without painted lashes); soft / bold only touch the head area and leave the alpha alone', () => {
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
    const an = { lensL: { cx: 400, cy: 400 }, lensR: { cx: 600, cy: 400 }, r: 50 };
    const pl = placementsFor(an, [{ sprite: 'brow', anchor: 'lens' }]); expect(pl).toHaveLength(2); expect(pl[1].mirror).toBe(true);
    expect(pl[0].cx + pl[1].cx).toBe(1000);
  });
});
