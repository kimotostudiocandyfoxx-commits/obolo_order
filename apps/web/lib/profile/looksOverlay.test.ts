import { describe, expect, it } from 'vitest';
import { PROFILE_ANIMAL_IDS } from './defaultProfile';
import { tintsOf } from './recolourAnimal';
import { LOOK_IDS, LOOK_JA, LOOK_SPRITE_NAMES, LOOK_SPRITE_PPU, anchorOf, applyLook, blushClean, cleanCheeks as cleanCheeksTs, eraseLashes, fixesOf, layersOf, lookTints, placementsFor, recolourTintsFor, type Sprite } from './looksOverlay';
// @ts-expect-error plain .mjs shared with the command line tool (pure maths, no sharp)
import * as C from '../../../../scripts/profile/looks-core.mjs';

// vitest chains synchronous tests through microtasks, so a file that is busy for more than 60 s never lets the worker's timers or its RPC answers run, and the run fails with 'Timeout calling onTaskUpdate'
// although every test passed (this file takes ~75 s on the CI runner): each heavy test first gives the event loop a turn.
const yieldToLoop = () => new Promise<void>((r) => setTimeout(r, 0));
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
/** region ids for the synthetic picture: blush region (7) = a disc at every anchor cheek (with an unlabelled speck inside), the rest 0 */
function cheekLabels() {
  const lab = new Uint8Array(W * H);
  for (const a of PROFILE_ANIMAL_IDS) { const an = anchorOf(a); for (const [i, lens] of [[0, an.lensL], [1, an.lensR]] as const) { const bl = an.blush?.[i]; const c = bl ?? { cx: lens.cx + (i ? 1 : -1) * 0.9 * an.r, cy: lens.cy + 1.7 * an.r, r: 0.6 * an.r };
    for (let y = Math.floor(c.cy - c.r); y <= c.cy + c.r; y++) for (let x = Math.floor(c.cx - c.r); x <= c.cx + c.r; x++) if (Math.hypot(x - c.cx, y - c.cy) <= c.r && !(Math.abs(x - c.cx - 5) < 2 && Math.abs(y - c.cy) < 2)) lab[y * W + x] = 7; } }
  const cat = anchorOf('cat'); for (const [i, lens] of [[0, cat.lensL], [1, cat.lensR]] as const) for (let k = 0; k < 3; k++) for (let t = 0; t < 40; t++) { const x = Math.round(lens.cx + (i ? 1 : -1) * (1.7 * cat.r + t)), y = Math.round(lens.cy + (0.5 + 0.75 * k) * cat.r + t * 0.3); for (let d = 0; d < 9; d++) lab[(y + d) * W + x] = 6; } // the cat's painted cheek stripes (region 6)
  return lab;
}
/** deterministic synthetic sprites: an off-centre blob with a soft edge (so mirror / rotation / scale all matter), sizes like the real ones */
function sprites(): Record<string, Sprite> {
  const out: Record<string, Sprite> = {}; let n = 0;
  for (const name of LOOK_SPRITE_NAMES) {
    const size = name === 'blush' || name.startsWith('swirl') ? 240 : 480; const data = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - size * (0.4 + 0.05 * n), y - size * 0.45); const a = Math.max(0, 1 - d / (size * 0.22));
      const q = (y * size + x) * 4; data[q] = 60 + ((x * 3) % 190); data[q + 1] = 90 + ((y * 5) % 140); data[q + 2] = 120; data[q + 3] = Math.round(a * 255);
    }
    out[name] = { w: size, h: size, data }; n++;
  }
  return out;
}

describe('looks overlay', () => {
  it('three looks with Japanese names; normal = the round swirl cheeks only, soft = lashes + blush only (no flower / ribbon), bold = brow + the wolf-style swirl cheeks (no lash, no temple marks)', () => {
    expect(LOOK_IDS).toEqual(['soft', 'normal', 'bold']);
    expect(LOOK_JA).toEqual({ soft: 'ふんわり', normal: 'ふつう', bold: 'きりっと' });
    expect(layersOf('normal').map((l) => l.sprite)).toEqual(['swirl-round']); expect(layersOf('bold').map((l) => l.sprite)).not.toContain('swirl-round'); expect(layersOf('normal').map((l) => l.sprite)).not.toContain('swirl-wolf');
    expect(layersOf('soft').map((l) => l.sprite)).toContain('lash'); expect(layersOf('soft').map((l) => l.sprite)).not.toContain('brow');
    expect(layersOf('bold').map((l) => l.sprite)).toContain('brow'); expect(layersOf('bold').map((l) => l.sprite)).not.toContain('lash');
    expect(layersOf('bold').map((l) => l.sprite)).toContain('swirl-wolf'); expect(layersOf('bold').map((l) => l.sprite)).not.toContain('temple');
    expect(layersOf('soft').map((l) => l.sprite).sort()).toEqual(['blush', 'lash']);
    for (const look of LOOK_IDS) for (const l of layersOf(look)) expect(LOOK_SPRITE_NAMES).toContain(l.sprite);
    expect(LOOK_SPRITE_NAMES.sort()).toEqual(['blush', 'brow', 'lash', 'swirl-round', 'swirl-wolf']);
  });
  it('cheeks per look: soft = pink blush, normal = round swirl and bold = wolf-style swirl for the swirl animals (none for the rest); painted lashes are removed in every look', () => {
    expect(fixesOf('soft')).toEqual({ lashOff: true }); expect(fixesOf('normal')).toEqual({ blushOff: true, lashOff: true }); expect(fixesOf('bold')).toEqual({ blushOff: true, lashOff: true });
    const swirled = PROFILE_ANIMAL_IDS.filter((a) => anchorOf(a).swirl); expect(swirled).toEqual([...PROFILE_ANIMAL_IDS]);
    for (const a of PROFILE_ANIMAL_IDS) {
      const an = anchorOf(a); const sw = placementsFor(an, layersOf('bold')).filter((p) => p.sprite === 'swirl-wolf'); const rd = placementsFor(an, layersOf('normal'));
      expect(sw).toHaveLength(an.swirl ? 2 : 0); expect(rd).toHaveLength(an.swirl ? 2 : 0); expect(rd.every((p) => p.sprite === 'swirl-round')).toBe(true);
      if (an.swirl) { expect(sw[0].mirror).toBe(false); expect(sw[1].mirror).toBe(true); expect(sw[0].cx).toBeLessThan(sw[1].cx); expect(sw[0].scale).toBeCloseTo((an.swirlS ?? 0.55) * an.r * 1.25, 5); expect(rd[0].scale).toBeCloseTo((an.swirlS ?? 0.55) * an.r, 5); expect(rd[0].tint).toBe('pink'); expect(sw[0].tint).toBe('swirl'); }
      expect(placementsFor(an, layersOf('soft')).filter((p) => p.sprite === 'blush')).toHaveLength(2 * (an.blushPasses ?? 1));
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
  it('cheek clean-up: only the cat\'s top painted cheek stripe (region 6 above stripeFill.maxY) is filled in every look, the lower two stay (recoloured with the forehead tint by the palette); blushOff / blushOffAlways re-fill the old blush (region 7); other animals have no stripe fill', () => {
    const labels = cheekLabels(); const b = base(); for (let p = 0; p < W * H; p++) if (labels[p] === 6) { b[p * 4] = 190; b[p * 4 + 1] = 185; b[p * 4 + 2] = 215; }
    expect(PROFILE_ANIMAL_IDS.filter((a) => anchorOf(a).stripeFill)).toEqual(['cat', 'wolf']);
    const cat = anchorOf('cat'); const maxY = Math.round(cat.lensL.cy + cat.r); expect((cat.stripeFill as { maxY?: number }).maxY).toBeGreaterThan(300);
    const test = { ...cat, stripeFill: { ...cat.stripeFill, maxY } };
    for (const look of LOOK_IDS) {
      const o = C.cleanCheeks(b, W, H, labels, test, fixesOf(look)) as Uint8ClampedArray; const oj = cleanCheeksTs(b, W, H, labels, test, fixesOf(look)); expect(Buffer.from(oj.buffer).equals(Buffer.from(o.buffer))).toBe(true);
      const none = C.cleanCheeks(b, W, H, labels, { ...test, stripeFill: undefined }, fixesOf(look)) as Uint8ClampedArray; // same without any stripe fill
      let up = 0, upLeft = 0, low = 0, lowKept = 0; for (let p = 0; p < W * H; p++) if (labels[p] === 6) { if (((p / W) | 0) < maxY) { up++; if (o[p * 4] < 215) upLeft++; } else { low++; if (o[p * 4] === none[p * 4] && o[p * 4 + 1] === none[p * 4 + 1] && o[p * 4 + 2] === none[p * 4 + 2]) lowKept++; } }
      expect(up).toBeGreaterThan(150); expect(upLeft / up).toBeLessThan(0.15); expect(low).toBeGreaterThan(300); expect(lowKept / low).toBeGreaterThan(0.9); // the stripe fill leaves the lower stripes alone (only the fade-out rim of the top one reaches them)
    }
    const dog = C.cleanCheeks(b, W, H, labels, anchorOf('dog'), fixesOf('soft')) as Uint8ClampedArray; expect(Buffer.from(dog.buffer).equals(Buffer.from(b.buffer))).toBe(true);
  }, 60000);  it('anchors: lenses level-ish and inside the picture, every placement inside the head area, every animal has the same pink soft blush rule (cat uses the plain palette blush)', () => {
    for (const a of PROFILE_ANIMAL_IDS) {
      const an = anchorOf(a); expect(an.lensL.cx).toBeLessThan(an.lensR.cx); expect(Math.abs(an.lensL.cy - an.lensR.cy)).toBeLessThan(0.15 * an.r * 2);
      expect(an.r).toBeGreaterThan(30); expect(an.r).toBeLessThan(70);
      for (const p of placementsFor(an, [...layersOf('soft'), ...layersOf('bold')])) { expect(p.cx).toBeGreaterThan(0); expect(p.cx).toBeLessThan(W); expect(p.cy).toBeGreaterThan(0); expect(p.cy).toBeLessThan(H * 0.5); }
    }
    expect(anchorOf('cat').blushOffAlways).toBe(true); expect(anchorOf('cat').blushStrength ?? 1).toBeGreaterThan(1); // cat soft blush = sprite (its painted cheek is filled in every look); the painted lower stripes stay
  });
  // one test per animal (3 looks each): the whole 8 x 3 walk was one 60 s synchronous block on the CI runner, which starved the vitest worker's RPC ("Timeout calling onTaskUpdate" failed the run); the assertions are unchanged
  for (const a of PROFILE_ANIMAL_IDS) it(`matches scripts/profile/looks-core.mjs pixel for pixel: ${a} x 3 looks (cheek clean-up, lash removal, blush-off tints, lashes, brows, swirl marks tinted by the palette)`, async () => {
    await yieldToLoop();
    const b = base(); const sp = sprites(); const labels = cheekLabels();
    for (const look of LOOK_IDS) {
      const tints = tintsOf(a, 'sakura'); const byName: Record<string, { L: number; C: number; h: number }> = {};
      ['fixed', 'robe', 'trim', 'boot', 'ear', 'forehead', 'cheek', 'blush', 'tail'].forEach((n, i) => { if (tints[i]) byName[n] = tints[i]!; });
      const ts = applyLook(a, look, b, W, H, sp, byName, labels);
      const fix = fixesOf(look); const cleaned = C.cleanCheeks(b, W, H, labels, anchorOf(a), fix) as Uint8ClampedArray; const jsBase = fix.lashOff ? (C.eraseLashes(cleaned, W, H, anchorOf(a)) as Uint8ClampedArray) : cleaned;
      const js = C.compositePlacements(jsBase, W, H, C.placementsFor(anchorOf(a), layersOf(look)), sp, LOOK_SPRITE_PPU, byName) as Uint8ClampedArray;
      expect(Buffer.from(ts.buffer).equals(Buffer.from(js.buffer))).toBe(true);
      expect(recolourTintsFor(a, look, tints)).toEqual(C.lookTints(anchorOf(a), fix, tints)); expect(lookTints(anchorOf(a), fix, tints)).toEqual(C.lookTints(anchorOf(a), fix, tints));
    }
  }, 60_000);
  it('every look only touches the head area and leaves the alpha alone (all 8 animals have swirl cheeks now, so normal changes pixels too)', () => {
    const b = base(); const sp = sprites(); const t = { boot: { L: 0.8, C: 0.1, h: 20 } };
    for (const look of ['soft', 'normal', 'bold'] as const) {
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
