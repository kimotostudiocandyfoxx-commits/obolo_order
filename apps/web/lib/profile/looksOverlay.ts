/**
 * Default-profile "looks" (ふんわり soft / ふつう normal / きりっと bold) composited over the recoloured base (design/spec/moon-core/PROFILE-DEFAULT.md, "Looks").
 * PURE: typed arrays in, typed array out, no DOM. TypeScript twin of scripts/profile/looks-core.mjs (the script is the reference; looksOverlay.test.ts compares
 * the two pixel for pixel). Data (layer lists per look, per-animal anchors measured from the sunglasses / region maps) = looks.json, shared with the script.
 * Browser plan: after recolourAnimal(...) (once per profile, result cached) call applyLook with the decoded sprite pixels (small transparent PNGs, loaded once
 * and shared by all animals), then cache the final bitmap; never per frame. Phase D wires the picker; animals.ts / core types are not touched here.
 */
import { type ProfileAnimalId } from './defaultProfile';
import { gamutAB, oklabToRgb } from './recolourAnimal';
import { type Tint } from './palettes';
import looksJson from './looks.json';

export const LOOK_IDS = ['soft', 'normal', 'bold'] as const;
export type LookId = (typeof LOOK_IDS)[number];
export const LOOK_JA: Record<LookId, string> = { soft: 'ふんわり', normal: 'ふつう', bold: 'きりっと' };
export const isLookId = (s: unknown): s is LookId => typeof s === 'string' && (LOOK_IDS as readonly string[]).includes(s);

export type Blush = { cx: number; cy: number; r: number };
export type LookAnchor = { lensL: { cx: number; cy: number }; lensR: { cx: number; cy: number }; r: number; blush?: (Blush | null)[]; blushStrength?: number; accent: { kind: 'flower' | 'ribbon'; dx: number; dy: number; s: number; rot?: number } };
export type LookLayer = { sprite: string; anchor: 'lens' | 'blush' | 'accent'; tint?: string; opacity?: number };
export type Placement = { sprite: string; tint: string | null; opacity: number; cx: number; cy: number; scale: number; rot: number; mirror: boolean };
export type Sprite = { w: number; h: number; data: Uint8Array | Uint8ClampedArray };
type LooksFile = { ppu: number; sprites: Record<string, { tint?: boolean }>; looks: Record<LookId, LookLayer[]>; anchors: Record<string, LookAnchor> };
const DATA = looksJson as unknown as LooksFile;

export const LOOK_SPRITE_NAMES = Object.keys(DATA.sprites);
export const LOOK_SPRITE_PPU = DATA.ppu;
export const anchorOf = (animal: ProfileAnimalId): LookAnchor => DATA.anchors[animal];
export const layersOf = (look: LookId): LookLayer[] => DATA.looks[look];

/** the layer placements of one animal's look */
export function placementsFor(anchor: LookAnchor, layers: LookLayer[]): Placement[] {
  const { lensL, lensR, r } = anchor; const tilt = Math.atan2(lensR.cy - lensL.cy, lensR.cx - lensL.cx);
  const mid = { cx: (lensL.cx + lensR.cx) / 2, cy: (lensL.cy + lensR.cy) / 2 };
  const out: Placement[] = [];
  for (const l of layers) {
    const sprite = l.sprite.replace('accent', anchor.accent.kind); const base = { sprite, tint: l.tint ?? null, opacity: l.opacity ?? 1 };
    if (l.anchor === 'lens') {
      out.push({ ...base, cx: lensL.cx, cy: lensL.cy, scale: r, rot: tilt, mirror: false });
      out.push({ ...base, cx: lensR.cx, cy: lensR.cy, scale: r, rot: tilt, mirror: true });
    } else if (l.anchor === 'blush') {
      const bl = anchor.blush ?? [null, null];
      for (const [i, lens] of [[0, lensL], [1, lensR]] as const) {
        const b = bl[i]; const sgn = i === 0 ? -1 : 1;
        const c = b ?? { cx: lens.cx + sgn * 0.9 * r, cy: lens.cy + 1.7 * r, r: 0.6 * r };
        out.push({ ...base, opacity: base.opacity * (anchor.blushStrength ?? 1), cx: c.cx, cy: c.cy, scale: (c.r * 1.35) / 1.5, rot: 0, mirror: false });
      }
    } else if (l.anchor === 'accent') {
      const a = anchor.accent; const c = Math.cos(tilt), s = Math.sin(tilt);
      out.push({ ...base, cx: mid.cx + (a.dx * c - a.dy * s) * r, cy: mid.cy + (a.dx * s + a.dy * c) * r, scale: a.s * r, rot: tilt + ((a.rot ?? 0) * Math.PI) / 180, mirror: false });
    }
  }
  return out;
}

/** grey shading (0..1) + palette tint -> sRGB bytes */
export function tintColour(t: Tint, g: number): [number, number, number] {
  const L = Math.min(0.99, Math.max(0.3, t.L + (g - 0.9) * 0.6));
  const ab = gamutAB(L, t.C, t.h);
  return oklabToRgb(L, ab[0], ab[1]);
}

/** rgba = the recoloured base pixels; sprites by name; tints = the palette tints by region name ('boot' ...). Returns a new array. */
export function compositePlacements(rgba: Uint8Array | Uint8ClampedArray, w: number, h: number, placements: Placement[], sprites: Record<string, Sprite>, ppu: number, tints: Record<string, Tint>): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  for (const pl of placements) {
    const sp = sprites[pl.sprite]; if (!sp) continue; const tint = pl.tint ? tints[pl.tint] : null;
    const halfSprite = (Math.hypot(sp.w, sp.h) / 2 / ppu) * pl.scale;
    const x0 = Math.max(0, Math.floor(pl.cx - halfSprite)), x1 = Math.min(w - 1, Math.ceil(pl.cx + halfSprite));
    const y0 = Math.max(0, Math.floor(pl.cy - halfSprite)), y1 = Math.min(h - 1, Math.ceil(pl.cy + halfSprite));
    const co = Math.cos(pl.rot), si = Math.sin(pl.rot), k = ppu / pl.scale;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - pl.cx, dy = y + 0.5 - pl.cy;
      let lx = dx * co + dy * si; const ly = -dx * si + dy * co; if (pl.mirror) lx = -lx;
      const u = lx * k + sp.w / 2 - 0.5, v = ly * k + sp.h / 2 - 0.5;
      const iu = Math.floor(u), iv = Math.floor(v); const fu = u - iu, fv = v - iv;
      let pr = 0, pg = 0, pb = 0, pa = 0;
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
        const xx = iu + i, yy = iv + j; if (xx < 0 || yy < 0 || xx >= sp.w || yy >= sp.h) continue;
        const wt = (i ? fu : 1 - fu) * (j ? fv : 1 - fv); const q = (yy * sp.w + xx) * 4; const a = (sp.data[q + 3] / 255) * wt;
        pr += sp.data[q] * a; pg += sp.data[q + 1] * a; pb += sp.data[q + 2] * a; pa += a;
      }
      const alpha = pa * pl.opacity; if (alpha <= 0.002) continue;
      let sr: number, sg: number, sb: number;
      if (tint) { const c = tintColour(tint, pr / pa / 255); sr = c[0]; sg = c[1]; sb = c[2]; } else { sr = pr / pa; sg = pg / pa; sb = pb / pa; }
      const o = (y * w + x) * 4; const ia = 1 - alpha;
      out[o] = out[o] * ia + sr * alpha; out[o + 1] = out[o + 1] * ia + sg * alpha; out[o + 2] = out[o + 2] * ia + sb * alpha;
    }
  }
  return out;
}

/** the whole job: recoloured pixels of (animal, colour) -> with the look on top. 'normal' returns a copy unchanged. */
export function applyLook(animal: ProfileAnimalId, look: LookId, recoloured: Uint8Array | Uint8ClampedArray, w: number, h: number, sprites: Record<string, Sprite>, tints: Record<string, Tint>): Uint8ClampedArray {
  return compositePlacements(recoloured, w, h, placementsFor(anchorOf(animal), layersOf(look)), sprites, DATA.ppu, tints);
}
