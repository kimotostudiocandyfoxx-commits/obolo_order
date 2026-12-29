/**
 * Robe patterns of the default-profile animals (design/spec/moon-core/PROFILE-3D.md "Robe patterns"). PURE: tints in, tints out.
 * A pattern only changes the TINTS of the robe region (and the trim for whitish); the palette of the member colour stays the single source of truth, so the 3D
 * shader (animalMaterial.setTints / setRobeHem), the CPU recolour (recolourAnimalPixels, 2D thumbnails) and the parity tests take the same numbers. No texture, no glb.
 *   classic = what shipped first: the whole coat in the member colour, lattice trim lighter, cuffs / laces in the colour (the 2D 'full' style).
 *   whitish = the older 2D style (R3): the coat almost white with a faint breath of the member colour, the colour sits in the lattice trim, cuffs and laces.
 *   ombre   = new: a white coat that melts into the member colour towards the hem and sleeve ends (the shader blends the robe tint by the rest-pose height).
 * Rejected candidates (contact sheet in profile-3d/robe-patterns/): deep (deep coat + cream trim) and midnight (dark coat + bright trim): yellow / green / orange turn muddy olive-brown.
 */
import type { Tint } from './palettes';

export const ROBE_IDS = ['classic', 'whitish', 'ombre'] as const;
export type RobeId = (typeof ROBE_IDS)[number];
export const DEFAULT_ROBE: RobeId = 'classic';
export const isRobeId = (v: unknown): v is RobeId => typeof v === 'string' && (ROBE_IDS as readonly string[]).includes(v);
export const ROBE_JA: Record<RobeId, string> = { classic: 'ぜんぶ', whitish: 'しろ', ombre: 'グラデ' };

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const ROBE = 1, TRIM = 2; // region ids

/** ombre: figure height (1.0 = ears, feet at 0) below which the coat is fully the member colour (y0) and above which it is the white top tint (y1); smoothstep between */
export const HEM = { y0: 0.2, y1: 0.5 } as const;
export const hemBlend = (y: number): number => { const t = clamp((y - HEM.y0) / (HEM.y1 - HEM.y0), 0, 1); return t * t * (3 - 2 * t); }; // 0 = hem tint, 1 = top tint (GLSL smoothstep)
// yellow / green (hue 70..170) look dirty (greenish beige) with the same chroma as the other hues: a touch less there (the 2D robeRecolour lifts them for the same reason)
const whiteOf = (r: Tint): Tint => (r.h >= 70 && r.h <= 170 ? { L: 0.96, C: 0.009 + r.C * 0.06, h: r.h } : { L: 0.955, C: 0.014 + r.C * 0.1, h: r.h });

/** the tints (array by region id, as tintsOf returns) of a robe pattern, derived from the classic tints of the same (animal, colour) */
export function applyRobe(tints: (Tint | null)[], id: RobeId): (Tint | null)[] {
  const r = tints[ROBE], t = tints[TRIM];
  if (id === 'classic' || !r || !t) return tints;
  const out = tints.slice();
  out[ROBE] = whiteOf(r);
  if (id === 'whitish') out[TRIM] = { L: clamp(t.L - 0.06, 0.78, 0.9), C: Math.min(0.15, t.C * 1.3), h: t.h };
  return out;
}
/** the hem tint of ombre (the classic robe tint the shader blends towards at the hem), null = no gradient. Pass the CLASSIC tints. */
export const robeHem = (classic: (Tint | null)[], id: RobeId): Tint | null => (id === 'ombre' ? classic[ROBE] : null);
/** CPU twin of the shader's robe tint at rest-pose height y (ombre): top tint blended to the hem tint */
export function robeTintAt(top: Tint, hem: Tint, y: number): Tint { const k = hemBlend(y); return { L: hem.L * (1 - k) + top.L * k, C: hem.C * (1 - k) + top.C * k, h: hem.h * (1 - k) + top.h * k }; }
