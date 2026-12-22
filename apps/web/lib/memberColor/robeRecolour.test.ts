import { describe, expect, it } from 'vitest';
import { MEMBER_COLOR_IDS } from '@/lib/planet/memberColor';
import { coatTopRow, isYellowGreen, maskUrlFor, oklabToRgb, recolourKey, recolourPixels, rgbToOklab, robePalette, type RobeMasks } from './robeRecolour';
import { demoSpecFor, parsePreview } from './previewFlag';

const W = 16, H = 16;
const fresh = () => { const px = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) { px[i * 4] = 157; px[i * 4 + 1] = 49; px[i * 4 + 2] = 33; px[i * 4 + 3] = 255; } return px; };
const masks = (v: { coat?: number; trim?: number; gem?: number; tas?: number }): RobeMasks => { const f = (x = 0) => new Uint8Array(W * H).fill(x); return { w: W, h: H, coat: f(v.coat), trim: f(v.trim), gem: f(v.gem), tas: f(v.tas) }; };

describe('robe recolour (pure)', () => {
  it('is deterministic', () => {
    const a = fresh(), b = fresh(); recolourPixels(a, masks({ coat: 255 }), 'sakura', 'whitish'); recolourPixels(b, masks({ coat: 255 }), 'sakura', 'whitish');
    expect(Array.from(a)).toEqual(Array.from(b));
  });
  it('never touches unmasked pixels or alpha', () => {
    const a = fresh(), orig = Array.from(a); recolourPixels(a, masks({}), 'ruri', 'full'); expect(Array.from(a)).toEqual(orig);
    const c = fresh(); recolourPixels(c, masks({ coat: 255, trim: 255, gem: 255, tas: 255 }), 'ruri', 'full');
    for (let i = 0; i < W * H; i++) expect(c[i * 4 + 3]).toBe(255);
  });
  it('whitish turns a red coat nearly white, full keeps it a member-coloured coat', () => {
    const w = fresh(), f = fresh(); recolourPixels(w, masks({ coat: 255 }), 'mint', 'whitish'); recolourPixels(f, masks({ coat: 255 }), 'mint', 'full');
    const Lw = rgbToOklab(w[0], w[1], w[2])[0], Lf = rgbToOklab(f[0], f[1], f[2])[0];
    expect(Lw).toBeGreaterThan(0.85); expect(Lf).toBeLessThan(Lw - 0.1);
    const [, a, b] = rgbToOklab(f[0], f[1], f[2]); const hue = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360; expect(Math.abs(hue - robePalette('mint').hue)).toBeLessThan(25);
  });
  it('output channels are always clamped bytes, for every colour, style and extreme mask', () => {
    for (const c of MEMBER_COLOR_IDS) for (const s of ['whitish', 'full'] as const) {
      const a = fresh(); a[0] = 0; a[1] = 0; a[2] = 0; a[4] = 255; a[5] = 255; a[6] = 255; recolourPixels(a, masks({ coat: 255, trim: 255, gem: 255, tas: 255 }), c, s);
      for (const v of a) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(255); expect(Number.isInteger(v)).toBe(true); }
    }
  });
  it('yellow and green are lifted (never darker/muddier than their own palette), and flagged', () => {
    expect(isYellowGreen(robePalette('tamago').hue)).toBe(true); expect(isYellowGreen(robePalette('wakaba').hue)).toBe(true); expect(isYellowGreen(robePalette('sakura').hue)).toBe(false);
    expect(robePalette('tamago').strong[0]).toBeGreaterThanOrEqual(0.78); expect(robePalette('wakaba').deep[0]).toBeGreaterThanOrEqual(0.7);
    const t = fresh(); recolourPixels(t, masks({ coat: 255 }), 'tamago', 'full'); const [L, a, b] = rgbToOklab(t[0], t[1], t[2]); expect(L).toBeGreaterThan(0.55); expect(Math.hypot(a, b)).toBeGreaterThan(0.04);
  });
  it('oklab round trip', () => { const [L, a, b] = rgbToOklab(120, 200, 80); const c = oklabToRgb(L, a, b); expect(Math.abs(c[0] - 120) + Math.abs(c[1] - 200) + Math.abs(c[2] - 80)).toBeLessThanOrEqual(3); });
  it('coat top row', () => { const m = masks({}); for (let x = 0; x < W; x++) m.coat[5 * W + x] = 255; expect(coatTopRow(m)).toBe(5); });
  it('cache keys differ by art, colour and style; mask files resolve', () => {
    const k = new Set([recolourKey('/a.webp', 'sakura', 'full'), recolourKey('/a.webp', 'sakura', 'whitish'), recolourKey('/a.webp', 'mint', 'full'), recolourKey('/b.webp', 'sakura', 'full')]); expect(k.size).toBe(4);
    expect(maskUrlFor('/lab/chibi2d/e01.webp')).toEqual({ url: '/lab/chibi2d/mc/e01.m.webp', kind: 'flat' });
    expect(maskUrlFor('/lab/motion-stickers/defaults/e01-talk.sheet.webp')?.kind).toBe('sheet');
    expect(maskUrlFor('/lab/motion-stickers/defaults/e01-talk.still.webp')?.url).toBe('/lab/motion-stickers/defaults/mc/e01-talk.still.m.webp');
    expect(maskUrlFor('/lab/motion-stickers/defaults/e03-talk.sheet.webp')).toBeNull(); expect(maskUrlFor('/x.png')).toBeNull();
  });
  it('preview flag: off unless ?mc=<valid id>; defaults to whitish; friends only with mcfriends=1 and never the own colour', () => {
    expect(parsePreview('')).toBeNull(); expect(parsePreview('?mc=nope')).toBeNull();
    expect(parsePreview('?mc=sakura')).toEqual({ me: { color: 'sakura', style: 'whitish' }, friends: false });
    expect(parsePreview('?mc=sky&robe=full&mcfriends=1')).toEqual({ me: { color: 'sky', style: 'full' }, friends: true });
    for (const f of ['e02', 'e03', 'e04', 'e05']) expect(demoSpecFor(f, { color: 'sakura', style: 'full' }).color).not.toBe('sakura');
    expect(demoSpecFor('e02', { color: 'sky', style: 'full' })).toEqual(demoSpecFor('e02', { color: 'sky', style: 'full' }));
  });
});
