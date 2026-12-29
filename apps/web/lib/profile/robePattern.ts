/**
 * Robe patterns of the default-profile animals (design/spec/moon-core/PROFILE-3D.md "Robe patterns"). PURE: tints in, tints out.
 * A pattern only changes the TINTS of the robe region (+ trim / cuffs for some); the palette of the member colour stays the single source of truth, so the 3D
 * shader (animalMaterial.setTints / setRobeHem), the CPU recolour (recolourAnimalPixels, 2D thumbnails) and the parity tests take the same numbers. No texture, no glb.
 *   classic  = what shipped first: the whole coat in the member colour, lattice trim lighter, cuffs / laces in the colour (the 2D 'full' style).
 *   whitish  = the older 2D style (R3): the coat almost white with a faint breath of the member colour, the colour sits in the lattice trim, cuffs and laces.
 *   ombre    = a white coat that melts into the member colour towards the hem and sleeve ends (the shader blends the robe tint by the rest-pose height).
 *   deep     = the whole coat in a DEEPER member colour (lighter shoulders / hood, deeper hem) with a cream lattice trim.
 *   midnight = a dark coat (the member colour only as a tint of the night, a touch deeper at the hem) with the lattice trim and cuffs bright in the member colour.
 * deep / midnight are tuned PER HUE (DEEP_ANCHORS / NIGHT_ANCHORS, interpolated over the hue of the classic coat): a plain "darker + same chroma" turns yellow / green / orange into
 * olive-brown mud and over-saturates blue, so yellow goes gold, green goes leaf, orange goes terracotta and the dark yellow / orange keep very little chroma.
 */
import type { Tint } from './palettes';
import type { ProfileAnimalId } from './defaultProfile';

export const ROBE_IDS = ['classic', 'whitish', 'ombre', 'deep', 'midnight'] as const;
export type RobeId = (typeof ROBE_IDS)[number];
export const DEFAULT_ROBE: RobeId = 'classic';
export const isRobeId = (v: unknown): v is RobeId => typeof v === 'string' && (ROBE_IDS as readonly string[]).includes(v);
export const ROBE_JA: Record<RobeId, string> = { classic: 'ぜんぶ', whitish: 'しろ', ombre: 'グラデ', deep: 'こい', midnight: 'よる' };

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const ROBE = 1, TRIM = 2, BOOT = 3; // region ids

/** ombre: figure height (1.0 = ears, feet at 0) below which the coat is fully the member colour (y0) and above which it is the white top tint (y1); smoothstep between */
export const HEM = { y0: 0.2, y1: 0.5 } as const;
export const hemBlend = (y: number): number => { const t = clamp((y - HEM.y0) / (HEM.y1 - HEM.y0), 0, 1); return t * t * (3 - 2 * t); }; // 0 = hem tint, 1 = top tint (GLSL smoothstep)
// yellow / green (hue 70..170) look dirty (greenish beige) with the same chroma as the other hues: a touch less there (the 2D robeRecolour lifts them for the same reason)
const whiteOf = (r: Tint): Tint => (r.h >= 70 && r.h <= 170 ? { L: 0.96, C: 0.009 + r.C * 0.06, h: r.h } : { L: 0.955, C: 0.014 + r.C * 0.1, h: r.h });

// ---- per-hue tuning (deep / midnight). One anchor per member colour hue (classic coat hue h); values between anchors are interpolated over the hue circle. dh = hue shift added to h.
type Anchor = { h: number; top: [number, number, number]; hem: [number, number, number]; trim?: [number, number]; boot?: [number, number] }; // [L, C, dh]
/** deep: lighter shoulders / hood (top) fading to a deeper hem; the trim is cream */
const DEEP_ANCHORS: Anchor[] = [
  { h: 8, top: [0.79, 0.115, -3], hem: [0.6, 0.145, -5] }, // sakura: rose -> raspberry
  { h: 62, top: [0.83, 0.11, -2], hem: [0.65, 0.14, -7] }, // coral: apricot -> terracotta (chroma kept, so it is orange and not brown)
  { h: 91, top: [0.86, 0.12, -2], hem: [0.74, 0.125, -10] }, // tamago: yellow -> gold / amber (not olive)
  { h: 120, top: [0.83, 0.095, 6], hem: [0.64, 0.11, 14] }, // wakaba: leaf -> fresh green (the hue goes greener, away from olive)
  { h: 193, top: [0.79, 0.08, -3], hem: [0.58, 0.095, 2] }, // mint: teal
  { h: 231, top: [0.83, 0.07, 0], hem: [0.62, 0.095, 6] }, // sky: soft blue -> cornflower
  { h: 264, top: [0.7, 0.1, 0], hem: [0.5, 0.115, 2] }, // ruri: royal blue, chroma lowered (the classic ruri is already saturated)
  { h: 304, top: [0.81, 0.095, 2], hem: [0.6, 0.125, 4] }, // fuji: lavender -> violet
];
/** midnight: a dark coat (the night, only tinted by the colour) a touch deeper at the hem; the trim and the cuffs / laces are the bright member colour */
const NIGHT_ANCHORS: Anchor[] = [
  { h: 8, top: [0.34, 0.055, -12], hem: [0.27, 0.05, -12], trim: [0.86, 0.115], boot: [0.8, 0.125] }, // sakura: dark wine
  { h: 62, top: [0.34, 0.03, -28], hem: [0.27, 0.027, -28], trim: [0.86, 0.115], boot: [0.8, 0.125] }, // coral: warm charcoal (a dark orange would be brown)
  { h: 91, top: [0.35, 0.02, -18], hem: [0.28, 0.018, -18], trim: [0.92, 0.135], boot: [0.87, 0.14] }, // tamago: near-neutral warm charcoal (a dark yellow would be olive)
  { h: 120, top: [0.34, 0.045, 28], hem: [0.27, 0.042, 28], trim: [0.88, 0.1], boot: [0.82, 0.105] }, // wakaba: deep forest (hue pulled to the cool green)
  { h: 193, top: [0.34, 0.05, 2], hem: [0.27, 0.045, 2], trim: [0.84, 0.095], boot: [0.78, 0.1] }, // mint: dark teal
  { h: 231, top: [0.35, 0.06, 16], hem: [0.28, 0.055, 16], trim: [0.88, 0.075], boot: [0.82, 0.085] }, // sky: dusk blue
  { h: 264, top: [0.33, 0.06, 4], hem: [0.26, 0.055, 4], trim: [0.82, 0.095], boot: [0.76, 0.105] }, // ruri: navy
  { h: 304, top: [0.34, 0.06, 2], hem: [0.27, 0.055, 2], trim: [0.86, 0.085], boot: [0.8, 0.095] }, // fuji: aubergine
];
const CREAM: Tint = { L: 0.965, C: 0.022, h: 85 };
/** the two anchors around hue h and the 0..1 position between them */
function around(list: Anchor[], h: number): [Anchor, Anchor, number] {
  const n = list.length; let lo = list[n - 1], hi = list[0], k = 0;
  for (let i = 0; i < n; i++) { const a = list[i], b = list[(i + 1) % n]; const span = ((b.h - a.h) % 360 + 360) % 360, off = ((h - a.h) % 360 + 360) % 360; if (off <= span) { lo = a; hi = b; k = span === 0 ? 0 : off / span; break; } }
  return [lo, hi, k];
}
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const mix3 = (a: [number, number, number], b: [number, number, number], k: number, h: number): Tint => ({ L: lerp(a[0], b[0], k), C: lerp(a[1], b[1], k), h: (h + lerp(a[2], b[2], k) + 360) % 360 });
const mix2 = (a: [number, number], b: [number, number], k: number, h: number): Tint => ({ L: lerp(a[0], b[0], k), C: lerp(a[1], b[1], k), h });
/** the tints of one tuned pattern for a classic coat of hue h: coat top, coat hem, trim (null = keep) and cuffs / laces (null = keep) */
export function robeSpec(id: 'deep' | 'midnight', h: number): { top: Tint; hem: Tint; trim: Tint | null; boot: Tint | null } {
  const [lo, hi, k] = around(id === 'deep' ? DEEP_ANCHORS : NIGHT_ANCHORS, h);
  const top = mix3(lo.top, hi.top, k, h), hem = mix3(lo.hem, hi.hem, k, h);
  if (id === 'deep') return { top, hem, trim: CREAM, boot: { L: hem.L + 0.03, C: hem.C, h: hem.h } };
  return { top, hem, trim: mix2(lo.trim!, hi.trim!, k, h), boot: mix2(lo.boot!, hi.boot!, k, h) };
}

/** the tints (array by region id, as tintsOf returns) of a robe pattern, derived from the classic tints of the same (animal, colour) */
export function applyRobe(tints: (Tint | null)[], id: RobeId): (Tint | null)[] {
  const r = tints[ROBE], t = tints[TRIM];
  if (id === 'classic' || !r || !t) return tints;
  const out = tints.slice();
  if (id === 'deep' || id === 'midnight') { const s = robeSpec(id, r.h); out[ROBE] = s.top; if (s.trim) out[TRIM] = s.trim; if (s.boot && tints[BOOT]) out[BOOT] = s.boot; return out; }
  out[ROBE] = whiteOf(r);
  if (id === 'whitish') out[TRIM] = { L: clamp(t.L - 0.06, 0.78, 0.9), C: Math.min(0.15, t.C * 1.3), h: t.h };
  return out;
}
/** the hem tint the shader blends the coat towards at the hem (ombre: the classic coat tint; deep / midnight: the tuned deeper hem), null = no gradient. Pass the CLASSIC tints. */
export function robeHem(classic: (Tint | null)[], id: RobeId): Tint | null {
  const r = classic[ROBE]; if (!r) return null;
  if (id === 'ombre') return r;
  if (id === 'deep' || id === 'midnight') return robeSpec(id, r.h).hem;
  return null;
}
/** CPU twin of the shader's robe tint at rest-pose height y: top tint blended to the hem tint */
export function robeTintAt(top: Tint, hem: Tint, y: number): Tint { const k = hemBlend(y); return { L: hem.L * (1 - k) + top.L * k, C: hem.C * (1 - k) + top.C * k, h: hem.h * (1 - k) + top.h * k }; }

/**
 * Per-animal CHROMA gain of the robe / trim / cuffs (owner approved 2026-12: the 3D dog recoloured washed-out next to the rabbit at the same member colour, because its source robe texel is a low-saturation olive).
 * Only the chroma C of the tint is scaled (lightness and hue are kept); the shader's / CPU's chroma-only gamut mapping clamps what does not fit, so nothing clips. Fur / face / paw regions are never touched.
 * Applies to all 5 robe patterns (the gain sits AFTER the pattern, on the final tints and on the hem tint). Other animals can be tuned later by adding a row here. Used by tints3dOf / hem3dOf (recolourAnimal.ts), i.e. the 3D avatar and its thumbnails.
 */
export const ROBE_CHROMA_GAIN: Partial<Record<ProfileAnimalId, number>> = { dog: 1.3 };
/** bump when ROBE_CHROMA_GAIN changes the look of a baked thumbnail (the snapKey carries it, so old bitmaps are never answered) */
export const ROBE_GAIN_VERSION = 1;
export const robeChromaGain = (animal: ProfileAnimalId): number => ROBE_CHROMA_GAIN[animal] ?? 1;
/** the regions the gain is applied to: coat, lattice trim, cuffs / laces */
const GAIN_REGIONS = [ROBE, TRIM, BOOT] as const;
const gainTint = (t: Tint, g: number): Tint => ({ L: t.L, C: t.C * g, h: t.h });
/** tints (array by region id) with the animal's robe chroma gain applied to coat / trim / cuffs; returns the SAME array when the gain is 1 */
export function gainRobeTints(animal: ProfileAnimalId, tints: (Tint | null)[]): (Tint | null)[] {
  const g = robeChromaGain(animal); if (g === 1) return tints;
  const out = tints.slice(); for (const k of GAIN_REGIONS) { const t = out[k]; if (t) out[k] = gainTint(t, g); }
  return out;
}
/** the hem tint (robeHem result) with the animal's gain */
export function gainHem(animal: ProfileAnimalId, hem: Tint | null): Tint | null { const g = robeChromaGain(animal); return hem && g !== 1 ? gainTint(hem, g) : hem; }
