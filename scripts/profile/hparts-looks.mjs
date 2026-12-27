// Round 3: the 3 LOOKS for the human figures as free procedural overlays (reuses the animals' machinery: looks.json layer lists, the sprite PNGs, looks-core compositePlacements).
//   soft   ふんわり : skin-derived cheeks (the base blush, hue / chroma derived from the tone, strengthened on dark tones) + short narrow lashes on each lens
//   normal ふつう  : round swirl cheeks, FIXED natural pink (as the animals) - or 'rose' = skin-derived (see PROFILE-HUMAN-PARTS.md ROUND 3 for the comparison) - no lashes, base blush off
//   bold   きりっと : wolf swirl in the member-colour-derived tint (as the animals) + brow accent above each lens in the hair colour made darker (bald: neutral dark brown), base blush off
// Registration: the anchors (lens centres / radius, cheek centres / radius) are MEASURED on the layers of the head that is being composed (normal head or a contour bake), so the overlay follows the warp.
// Symmetry: placements are built from the mean of the two measured lenses / cheeks about the face axis, mirrored exactly (no tilt), so the overlay itself is left / right symmetric.
// The overlay is painted into the base layer only on skin pixels (labels 7, 9, 10): never on background; hair / cover / glasses are drawn above it, so a fringe or scarf clips the brow by construction.
import { readFileSync } from 'node:fs';
import { sharp } from './hparts-lib.mjs';
import { compositePlacements, placementsFor } from './looks-core.mjs';
import { rgbToOklab } from './recolour-core.mjs';
const J = (p) => JSON.parse(readFileSync(p, 'utf8'));
export const LOOKS = ['soft', 'normal', 'bold'];
export const LOOK_JA = { soft: 'ふんわり', normal: 'ふつう', bold: 'きりっと' };
const smooth = (a, b, x) => { const t = (x - a) / (b - a); const u = t < 0 ? 0 : t > 1 ? 1 : t; return u * u * (3 - 2 * u); };
/** skin-derived cheek colour (OKLCH): light -> pink, mid -> salmon, dark -> deep rosy brown / wine; never grey / purple (hue 7..24) */
export const roseOf = (s) => { const t = smooth(0.35, 0.9, s.L); return { L: s.L + 0.05 * (1 - t) - 0.10 * t, C: 0.125 - 0.01 * t, h: 24 - 17 * t }; };
/** ふつう cheek tint: 'auto' (default) = the animals' fixed pink on light tones fading to the skin-derived rose on mid / dark tones; 'pink' / 'rose' force one (used by the comparison sheet) */
export const cheekTint = (mode, s) => { if (mode === 'pink') return PINK; const r = roseOf(s); if (mode === 'rose') return r; const k = smooth(0.58, 0.78, s.L); return { L: r.L + (PINK.L - r.L) * k, C: r.C + (PINK.C - r.C) * k, h: r.h + (PINK.h - r.h) * k }; };
export const PINK = { L: 0.77, C: 0.11, h: 7 };   // the animals' fixed natural pink
/** blush tuning for the soft look: stronger chroma and a redder hue on dark tones (light tones unchanged) */
export const SOFT_TUNE = { blushDark: 0.04 };
/** brow / accent colour = hair colour made a bit darker; white / grey hair -> grey; bald -> neutral dark brown */
export function browColour(hair) {
  if (!hair) return { L: 0.36, C: 0.035, h: 55 };
  const L = hair.L > 0.8 ? 0.62 : Math.max(0.3, hair.L - 0.1), C = hair.L > 0.8 || hair.C < 0.02 ? Math.min(hair.C, 0.01) : hair.C * 0.9;
  return { L, C, h: hair.h };
}
export async function loadLooks(root = '.', dir) {
  const data = J(`${root}/apps/web/lib/profile/looks.json`); const sprites = {};
  for (const n of Object.keys(data.sprites)) { const { data: d, info } = await sharp(`${root}/apps/web/public/profile-default/looks/${n}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); sprites[n] = { w: info.width, h: info.height, data: new Uint8Array(d.buffer, d.byteOffset, d.length) }; }
  // tintable copy of the brow (white shading -> exact colour through tintColour at g = 0.9)
  const b = sprites.brow, bt = new Uint8Array(b.data); for (let i = 0; i < bt.length; i += 4) { bt[i] = bt[i + 1] = bt[i + 2] = 230; } sprites.browTint = { w: b.w, h: b.h, data: bt };
  // anchors measured on this head's layers
  const g = J(`${dir}/glasses.meta.json`); const gl = await sharp(`${dir}/glasses.webp`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const lens = [[0, 0, 0], [0, 0, 0]]; const mid = g.offset[0] + gl.info.width / 2;
  for (let y = 0; y < gl.info.height; y++) for (let x = 0; x < gl.info.width; x++) { const o = (y * gl.info.width + x) * 4; if (gl.data[o + 3] > 200 && (gl.data[o] + gl.data[o + 1] + gl.data[o + 2]) / 3 < 70) { const k = x + g.offset[0] < mid ? 0 : 1; lens[k][0] += x + g.offset[0]; lens[k][1] += y + g.offset[1]; lens[k][2]++; } }
  const reg = await sharp(`${dir}/base.region.png`).removeAlpha().raw().toBuffer(); const W = 1024; const bl = [[0, 0, 0], [0, 0, 0]];
  for (let p = 0; p < reg.length / 3; p++) if (Math.round(reg[p * 3] / 16) === 7) { const x = p % W, y = (p / W) | 0; const k = x < mid ? 0 : 1; bl[k][0] += x; bl[k][1] += y; bl[k][2]++; }
  const L = lens.map((a) => [a[0] / a[2], a[1] / a[2], Math.sqrt(a[2] / Math.PI)]), B = bl.map((a) => [a[0] / a[2], a[1] / a[2], Math.sqrt(a[2] / Math.PI)]);
  const xc = (L[0][0] + L[1][0]) / 2, hl = (L[1][0] - L[0][0]) / 2, yl = (L[0][1] + L[1][1]) / 2, r = (L[0][2] + L[1][2]) / 2;
  const hb = (B[1][0] - B[0][0]) / 2, yb = (B[0][1] + B[1][1]) / 2, rb = (B[0][2] + B[1][2]) / 2;
  const anchor = { lensL: { cx: xc - hl, cy: yl }, lensR: { cx: xc + hl, cy: yl }, r, blush: [{ cx: xc - hb, cy: yb, r: rb }, { cx: xc + hb, cy: yb, r: rb }], swirl: true };
  return { data, sprites, anchor, ppu: data.ppu };
}
/** layers of a look for the humans (the animals' looks.json lists, with the brow tinted by hair and the soft look's lash drawn short) */
export function layersOfLook(look, cheek = 'pink') {
  if (look === 'soft') return [{ sprite: 'lash', anchor: 'lens' }];
  if (look === 'normal') return [{ sprite: 'swirl-round', anchor: 'swirl', tint: 'cheek', opacity: 0.8 }];
  return [{ sprite: 'swirl-wolf', anchor: 'swirl', tint: 'swirl', size: 1.25 }, { sprite: 'browTint', anchor: 'lens', tint: 'brow' }];
}
/** paint a look into `out` (canvas RGBA of the recoloured base); skin: {L,C,h}; labels: region ids; tints = palette tints of the robe; hair = OKLCH of the hair colour or null */
export function applyHumanLook(out, labels, W, H, L, look, skin, tints, hair, opts = {}) {
  if (!look) return;
  const cheek = opts.cheek ?? 'auto'; let layers = layersOfLook(look, cheek);
  const dark = 1 - smooth(0.35, 0.9, skin.L);
  layers = layers.map((l) => (l.sprite === 'swirl-round' ? { ...l, opacity: Math.min(1, (l.opacity ?? 1) + 0.2 * dark) } : l));
  const T = { ...tints, cheek: cheekTint(cheek, skin), brow: browColour(hair) };
  const pls = placementsFor(L.anchor, layers).map((p) => (p.sprite === 'lash' ? { ...p, rot: 0 } : p.sprite === 'browTint' ? { ...p, rot: 0 } : p));
  const comp = compositePlacements(out, W, H, pls, L.sprites, L.ppu, T);
  for (let p = 0; p < W * H; p++) { const k = labels[p]; if (k === 7 || k === 9 || k === 10) { out[p * 4] = comp[p * 4]; out[p * 4 + 1] = comp[p * 4 + 1]; out[p * 4 + 2] = comp[p * 4 + 2]; } }
}
