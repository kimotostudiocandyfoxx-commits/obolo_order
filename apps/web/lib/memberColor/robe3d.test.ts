import { describe, expect, it } from 'vitest';
import { MEMBER_COLOR_IDS } from '@/lib/planet/memberColor';
import { RECIPE, recolourPixels, type RobeMasks } from './robeRecolour';
import { ROBE_GLSL_DECL, ROBE_GLSL_FRAG, robeTexel, robeVec } from './robe3d';

const LIN = (c: number) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const ENC = (c: number) => { const v = Math.min(1, Math.max(0, c)); return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); };
// sample texels: the robe's red, its shades, a cream trim, a blue gem / tassel, a pale cord
const SAMPLES: Array<[number, number, number]> = [[182, 58, 44], [140, 40, 30], [210, 90, 70], [120, 30, 24], [244, 228, 205], [230, 200, 180], [60, 100, 170], [30, 50, 100], [220, 215, 200]];

/** the reference: the 2D recolour (recolourPixels) on a 1 x 1 "picture" whose single texel carries the masks */
function twoD(rgb: [number, number, number], m: { coat: number; trim: number; gem: number; tas: number }, color: string, style: 'whitish' | 'full'): [number, number, number] {
  const px = new Uint8ClampedArray([rgb[0], rgb[1], rgb[2], 255]);
  const masks: RobeMasks = { w: 1, h: 1, coat: Uint8Array.of(m.coat * 255), trim: Uint8Array.of(m.trim * 255), gem: Uint8Array.of(m.gem * 255), tas: Uint8Array.of(m.tas * 255) };
  recolourPixels(px, masks, color as never, style, 1, 0);
  return [px[0], px[1], px[2]];
}

describe('3D robe recolour = the 2D recolour (same recipe, same palette, both styles, all 8 colours)', () => {
  const REGIONS = [{ coat: 1, trim: 0, gem: 0, tas: 0 }, { coat: 0, trim: 1, gem: 0, tas: 0 }, { coat: 0, trim: 0, gem: 1, tas: 0 }, { coat: 0, trim: 0, gem: 0, tas: 1 }];
  it.each(MEMBER_COLOR_IDS.flatMap((c) => (['whitish', 'full'] as const).map((s) => [c, s] as const)))('%s / %s: every region, every sample texel, within 2 of 255 per channel', (color, style) => {
    const v = robeVec(color, style);
    let worst = 0;
    for (const rgb of SAMPLES) for (const m of REGIONS) {
      const a = twoD(rgb, m, color, style);
      const t = robeTexel([LIN(rgb[0]), LIN(rgb[1]), LIN(rgb[2])], m, 1, v);
      worst = Math.max(worst, ...a.map((x, i) => Math.abs(x - ENC(t[i]))));
    }
    expect(worst).toBeLessThanOrEqual(2);
  });
  it('the hood lining (full style) is lighter inside the hood than below it; whitish has no lining term', () => {
    const dark: [number, number, number] = [LIN(120), LIN(30), LIN(24)], m = { coat: 1, trim: 0, gem: 0, tas: 0 };
    const full = robeVec('sky', 'full'), white = robeVec('sky', 'whitish');
    expect(robeTexel(dark, m, 1, full)[0]).toBeGreaterThan(robeTexel(dark, m, 0, full)[0]);
    expect(robeTexel(dark, m, 1, white)).toEqual(robeTexel(dark, m, 0, white));
  });
  it('a texel with no mask and a robe with no colour stay exactly as they were (skin, boots, trousers, face are never touched)', () => {
    const skin: [number, number, number] = [LIN(214), LIN(150), LIN(120)];
    expect(robeTexel(skin, { coat: 0, trim: 0, gem: 0, tas: 0 }, 1, robeVec('sky', 'full'))).toEqual(skin);
    expect(robeTexel(skin, { coat: 1, trim: 1, gem: 1, tas: 1 }, 1, { A: [0, 0, 0, 0], B: [0, 0, 0, 0], C: [0, 0, 0, 0], D: [0, 0, 0, 0] })).toEqual(skin);
  });
  it('the yellow-green colours lift the lightness (RECIPE.full.ygLift) and the packed number says so', () => {
    expect(robeVec('wakaba', 'full').A[3]).toBeGreaterThan(3.5);
    expect(robeVec('sakura', 'full').A[3]).toBe(2);
    expect(RECIPE.full.ygLift).toBeGreaterThan(0);
  });
  it('the shader source carries every region and both styles', () => {
    for (const k of ['uRobeMask', 'robeRecolour', 'vHood', 'rss(0.46, 0.3, L)']) expect(ROBE_GLSL_DECL).toContain(k);
    expect(ROBE_GLSL_FRAG).toContain('vMapUv');
    expect(ROBE_GLSL_DECL.endsWith('\n')).toBe(true); // the next line of the shader is a #define
  });
});
