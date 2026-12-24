// Default-profile "looks" compositing: PURE core (no IO). TypeScript twin: apps/web/lib/profile/looksOverlay.ts (a unit test compares them pixel for pixel).
// A look = a list of sprite layers (looks.json) placed on the RECOLOURED base: lens-anchored (lashes, brows, temple marks: one placement per sunglasses lens,
// right lens mirrored), blush-anchored (soft blush at the measured cheek) or accent-anchored (flower / ribbon, tinted by a palette region). Sprites are small
// transparent PNGs shared by all animals; per animal only the anchors (lens centres + radius measured from the art, blush centroids from the region map,
// hand-tuned accent position) differ. Sampling: bilinear on premultiplied RGBA, source-over in sRGB bytes, bytes rounded after every placement.
import { gamutAB, oklabToRgb } from './recolour-core.mjs';

export const LOOK_IDS = ['soft', 'normal', 'bold'];
export const LOOK_JA = { soft: 'ふんわり', normal: 'ふつう', bold: 'きりっと' };

/** the layer placements of one animal's look: [{sprite, tint, cx, cy, scale (px per sprite unit), rot, mirror, opacity}] */
export function placementsFor(anchor, layers) {
  const { lensL, lensR, r } = anchor; const tilt = Math.atan2(lensR.cy - lensL.cy, lensR.cx - lensL.cx);
  const mid = { cx: (lensL.cx + lensR.cx) / 2, cy: (lensL.cy + lensR.cy) / 2 };
  const out = [];
  for (const l of layers) {
    const sprite = l.sprite.replace('accent', anchor.accent.kind); const base = { sprite, tint: l.tint ?? null, opacity: l.opacity ?? 1 };
    if (l.anchor === 'lens') {
      out.push({ ...base, cx: lensL.cx, cy: lensL.cy, scale: r, rot: tilt, mirror: false });
      out.push({ ...base, cx: lensR.cx, cy: lensR.cy, scale: r, rot: tilt, mirror: true });
    } else if (l.anchor === 'blush') {
      const bl = anchor.blush ?? [null, null];
      for (const [i, lens] of [[0, lensL], [1, lensR]]) {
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

/** grey shading (0..1) + palette tint {L,C,h} -> sRGB bytes */
export function tintColour(t, g) {
  const L = Math.min(0.99, Math.max(0.3, t.L + (g - 0.9) * 0.6)); const hr = (t.h * Math.PI) / 180;
  const ab = gamutAB(L, t.C, t.h); void hr;
  return oklabToRgb(L, ab[0], ab[1]);
}

/**
 * rgba: base pixels (already recoloured); sprites: { name: { w, h, data (non-premultiplied RGBA bytes) } }; ppu: sprite pixels per unit;
 * tints: { boot: {L,C,h}, ... } palette tints by region name. Returns a new Uint8ClampedArray.
 */
export function compositePlacements(rgba, w, h, placements, sprites, ppu, tints) {
  const out = new Uint8ClampedArray(rgba);
  for (const pl of placements) {
    const sp = sprites[pl.sprite]; if (!sp) continue; const tint = pl.tint ? tints[pl.tint] : null;
    const halfSprite = Math.hypot(sp.w, sp.h) / 2 / ppu * pl.scale; // dest radius covering the rotated sprite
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
      let sr, sg, sb;
      if (tint) { const c = tintColour(tint, pr / pa / 255); sr = c[0]; sg = c[1]; sb = c[2]; } else { sr = pr / pa; sg = pg / pa; sb = pb / pa; }
      const o = (y * w + x) * 4; const ia = 1 - alpha;
      out[o] = out[o] * ia + sr * alpha; out[o + 1] = out[o + 1] * ia + sg * alpha; out[o + 2] = out[o + 2] * ia + sb * alpha;
    }
  }
  return out;
}
