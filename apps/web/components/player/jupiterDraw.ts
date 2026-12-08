'use client';

import type { FigureWings } from '@obolo/shared';
import { DEFAULT_WING_CUT, WING_FOLD, WING_OVERLAP, wingCutOf } from '@/lib/planetTemplate/jupiter';
import { measureBack, type BackShape } from './raceDraw';

/**
 * Jupiter ショータイム's offscreen drawings (client 2026-12-07). Everything that does not change frame to frame is drawn
 * ONCE into a canvas at the screen's resolution — the parallax layers as seamless strips (the picture and its mirror
 * side by side, so a scroll never shows a seam), the trunk as a seamless column, the plane with its pilot sitting in it,
 * each butterfly with the little framed artwork it carries. A frame then only blits (no ctx.filter, no shadowBlur:
 * Safari's 2D canvas is slow at both). Pictures are drawn only once decoded (Safari drew undecoded ones as nothing).
 */

export const mk = (w: number, h: number): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};

const iw = (i: HTMLImageElement) => i.naturalWidth || i.width;
const ih = (i: HTMLImageElement) => i.naturalHeight || i.height;

/** a horizontal strip: the picture scaled to `h` device px tall, then its mirror — seamless every 2× its width */
export function hStrip(img: HTMLImageElement, h: number): HTMLCanvasElement {
  const w = Math.round((iw(img) / ih(img)) * h);
  const c = mk(w * 2, h);
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0, w, h);
  g.save();
  g.translate(w * 2, 0);
  g.scale(-1, 1);
  g.drawImage(img, 0, 0, w, h);
  g.restore();
  return c;
}

/** a vertical strip: the picture scaled to `w` device px wide, then its upside-down mirror — seamless every 2× its height */
export function vStrip(img: HTMLImageElement, w: number): HTMLCanvasElement {
  const h = Math.round((ih(img) / iw(img)) * w);
  const c = mk(w, h * 2);
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0, w, h);
  g.save();
  g.translate(0, h * 2);
  g.scale(1, -1);
  g.drawImage(img, 0, 0, w, h);
  g.restore();
  return c;
}

/**
 * Mode B on a wide screen (client 2026-12-07: the trunk was a centre column with hard edges against the sky): the
 * trunk strip widened to `W` device px — the trunk in the middle, its picture mirrored outward on both sides (a mirror
 * continues every edge pixel, so there is no seam), then a soft leafy haze that deepens toward the sides so the real
 * trunk stays the centre of attention. Still seamless top to bottom (every column comes from the seamless strip).
 */
export function wideTrunk(strip: HTMLCanvasElement, W: number): HTMLCanvasElement {
  const tw = strip.width;
  if (W <= tw + 2) return strip;
  const H = strip.height;
  const x0 = Math.round((W - tw) / 2);
  // 1) the sides: the trunk mirrored outward (no seam at any edge), then softened like far, out-of-focus forest —
  //    drawn small and scaled back up (a cheap blur, done once), so the mirror never reads as a kaleidoscope
  const sides = mk(W, H);
  const sg = sides.getContext('2d')!;
  for (let k = 0; x0 - k * tw > -tw || x0 + k * tw < W; k++) {
    const flip = k % 2 === 1;
    for (const x of k === 0 ? [x0] : [x0 - k * tw, x0 + k * tw]) {
      if (x + tw < 0 || x > W) continue;
      if (flip) {
        sg.save();
        sg.translate(x + tw, 0);
        sg.scale(-1, 1);
        sg.drawImage(strip, 0, 0);
        sg.restore();
      } else sg.drawImage(strip, x, 0);
    }
  }
  const f = 0.07;
  const small = mk(W * f, H * f);
  const smg = small.getContext('2d')!;
  smg.imageSmoothingQuality = 'high';
  smg.drawImage(sides, 0, 0, small.width, small.height);
  const c = mk(W, H);
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(small, 0, 0, W, H);
  // the leafy haze over the soft sides
  const e = x0 / W;
  const haze = g.createLinearGradient(0, 0, W, 0);
  haze.addColorStop(0, 'rgba(60,92,36,.55)');
  haze.addColorStop(Math.max(0, e), 'rgba(120,150,70,.25)');
  haze.addColorStop(0.5, 'rgba(255,240,190,0)');
  haze.addColorStop(Math.min(1, 1 - e), 'rgba(120,150,70,.25)');
  haze.addColorStop(1, 'rgba(60,92,36,.55)');
  g.fillStyle = haze;
  g.fillRect(0, 0, W, H);
  // 2) the real trunk, sharp, its two edges feathered into the soft forest (no hard vertical line)
  const sharp = mk(tw, H);
  const shg = sharp.getContext('2d')!;
  shg.drawImage(strip, 0, 0);
  shg.globalCompositeOperation = 'destination-in';
  const m = shg.createLinearGradient(0, 0, tw, 0);
  m.addColorStop(0, 'rgba(0,0,0,0)');
  m.addColorStop(0.14, 'rgba(0,0,0,1)');
  m.addColorStop(0.86, 'rgba(0,0,0,1)');
  m.addColorStop(1, 'rgba(0,0,0,0)');
  shg.fillStyle = m;
  shg.fillRect(0, 0, tw, H);
  g.drawImage(sharp, x0, 0);
  return c;
}

/** blit a seamless horizontal strip scrolled by `x` device px, its top at `y` */
export function blitH(g: CanvasRenderingContext2D, strip: HTMLCanvasElement, x: number, y: number, W: number) {
  const p = strip.width;
  let sx = ((x % p) + p) % p;
  let dx = 0;
  while (dx < W) {
    const take = Math.min(p - sx, W - dx);
    g.drawImage(strip, sx, 0, take, strip.height, dx, y, take, strip.height);
    dx += take;
    sx = 0;
  }
}

/** blit a seamless vertical strip scrolled by `y` device px (the world moves DOWN as we climb), its left at `x` */
export function blitV(g: CanvasRenderingContext2D, strip: HTMLCanvasElement, x: number, y: number, H: number) {
  const p = strip.height;
  let sy = (((-y) % p) + p) % p;
  let dy = 0;
  while (dy < H) {
    const take = Math.min(p - sy, H - dy);
    g.drawImage(strip, 0, sy, strip.width, take, x, dy, strip.width, take);
    dy += take;
    sy = 0;
  }
}

/**
 * Where the pilot sits in each painted plane (fractions of its square, measured on design/cast/jupiter-show/plane-*):
 * the cockpit's centre, the cushion line (the pilot's waist goes there) and the rim line (everything of the plane below
 * it is drawn again OVER the pilot, so they sit IN the plane — the Mercury minis' boat → character → front layer).
 */
// client 2026-12-08: the home's own leaf biplane (design/cast/quality-a2), its open cockpit measured on the picture
export const SEATS = {
  side: { cx: 0.5, waistY: 0.47, cutY: 0.455, shoulder: 0.2 },
  rear: { cx: 0.5, waistY: 0.415, cutY: 0.4, shoulder: 0.19 },
} as const;

export interface PlaneSprite {
  canvas: HTMLCanvasElement;
  /** device px the sprite reaches above the plane's square (the pilot's head) */
  top: number;
}

/**
 * The plane with its pilot in the cockpit, as one sprite of `size` device px (the plane's square): the plane → a soft
 * contact shadow → the pilot (scaled by the shoulders, the waist on the cushion line, auto-measured from the picture's
 * alpha) → the plane's part below the rim line again, over the pilot's lower body. No pilot: a little round head in a
 * cap, so the cockpit is never empty and never a stranger.
 */
export function planeSprite(plane: HTMLImageElement, pilot: HTMLImageElement | null, view: 'side' | 'rear', size: number): PlaneSprite {
  const seat = SEATS[view];
  const shape: BackShape | null = pilot ? measureBack(pilot) : null;
  const scale = shape ? (seat.shoulder * size) / Math.max(1, shape.shoulder) : 0;
  const headTop = shape ? seat.waistY * size - (shape.waist - shape.head) * scale : seat.waistY * size - size * 0.16;
  const top = Math.max(0, Math.ceil(-headTop + size * 0.02));
  const c = mk(size, size + top);
  const g = c.getContext('2d')!;
  g.translate(0, top);
  g.drawImage(plane, 0, 0, size, size);
  // the pilot
  g.save();
  g.beginPath();
  g.rect(0, -top, size, seat.cutY * size + top + size * 0.02);
  g.clip();
  if (pilot && shape) {
    const dw = shape.w * scale;
    const dh = shape.h * scale;
    const dx = seat.cx * size - shape.cx * scale;
    const dy = seat.waistY * size - shape.waist * scale;
    // a soft shadow on the seat, under the body
    const sh = g.createRadialGradient(seat.cx * size, seat.cutY * size, 1, seat.cx * size, seat.cutY * size, seat.shoulder * size);
    sh.addColorStop(0, 'rgba(40,20,0,.35)');
    sh.addColorStop(1, 'rgba(40,20,0,0)');
    g.fillStyle = sh;
    g.fillRect(seat.cx * size - seat.shoulder * size, seat.cutY * size - seat.shoulder * size * 0.4, seat.shoulder * size * 2, seat.shoulder * size * 0.8);
    g.drawImage(pilot, dx, dy, dw, dh);
  } else {
    const r = size * 0.075;
    const x = seat.cx * size;
    const y = seat.cutY * size - r * 0.9;
    g.fillStyle = '#ffe1c4';
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#8a5a2b';
    g.beginPath();
    g.arc(x, y - r * 0.25, r * 1.04, Math.PI, Math.PI * 2);
    g.fill();
  }
  g.restore();
  // the plane's front (below the rim) over the pilot's lower body
  const sy = Math.round(seat.cutY * ih(plane));
  g.drawImage(plane, 0, sy, iw(plane), ih(plane) - sy, 0, seat.cutY * size, size, size - seat.cutY * size);
  return { canvas: c, top };
}

export interface FlyerSprite {
  /** the whole picture (its size; the frame draws the three parts below) */
  wings: HTMLCanvasElement;
  /**
   * The Jupiter home's cut (03 §1, jupiter.ts wingParts): the same picture in three — left wing, right wing, and the
   * body drawn over both — each wing folding around its hinge at the body's edge, 52% down. Same size as `wings`.
   */
  parts: WingSplit;
  /** the maker's own butterfly figure (a whole character) */
  maker?: boolean;
  /** the framed artwork it carries (null: still loading) */
  art: HTMLCanvasElement | null;
}

export interface WingSplit {
  left: HTMLCanvasElement;
  right: HTMLCanvasElement;
  body: HTMLCanvasElement;
  /** the hinges: x of the body's left / right edge, y at 52% (device px in the sprite) */
  hl: number;
  hr: number;
  hy: number;
  /** a wing folds to this much of its width at the top of the beat */
  fold: number;
}

/** a plain butterfly's body: the middle strip (percent of its width) */
export const PLAIN_CUT: readonly [number, number] = [43, 57];
/** where the cut is only the default guess (a member's figure not measured), a wing folds less */
export const GUESSED_FOLD = 0.62;

/**
 * Split a sprite into the home's three parts. `x0`/`fw` place the figure inside the sprite (a maker's figure is fitted
 * whole into the square, so its cut is in percent of the FIGURE's width), `[L, R]` the cut, `fold` how far a wing folds.
 * Each part is a canvas of the sprite's size with only its strip drawn (the wings overlap the body by WING_OVERLAP).
 */
export function splitWings(full: HTMLCanvasElement, x0: number, fw: number, [L, R]: readonly [number, number], fold: number): WingSplit {
  const w = full.width;
  const h = full.height;
  const hl = x0 + (L / 100) * fw;
  const hr = x0 + (R / 100) * fw;
  const ov = (WING_OVERLAP / 100) * fw;
  const part = (a: number, b: number) => {
    const c = mk(w, h);
    const sx = Math.max(0, Math.floor(a));
    const ex = Math.min(w, Math.ceil(b));
    if (ex > sx) c.getContext('2d')!.drawImage(full, sx, 0, ex - sx, h, sx, 0, ex - sx, h);
    return c;
  };
  return { left: part(0, hl + ov), right: part(hr - ov, w), body: part(hl, hr), hl, hr, hy: h * 0.52, fold };
}

/** a plain butterfly (`size` device px), cut into its wings and body */
export function wingSprite(img: HTMLImageElement, size: number): { full: HTMLCanvasElement; parts: WingSplit } {
  const c = mk(size, size);
  c.getContext('2d')!.drawImage(img, 0, 0, size, size);
  return { full: c, parts: splitWings(c, 0, size, PLAIN_CUT, WING_FOLD) };
}

/**
 * The maker's own Jupiter butterfly figure (client 2026-12-07: the butterflies are the makers themselves), fitted whole
 * into a `size` device px square (figures are not all square), centred, its bottom at the square's bottom — and cut into
 * wings and body exactly like the home: their measured cut, else the residents' table, else the default (a softer fold).
 */
export function makerSprite(img: HTMLImageElement, size: number, src: string | null = null, wings: FigureWings | null = null): { full: HTMLCanvasElement; parts: WingSplit } {
  const a = iw(img) / Math.max(1, ih(img));
  const w = a >= 1 ? size : size * a;
  const h = a >= 1 ? size / a : size;
  const c = mk(size, size);
  const x0 = (size - w) / 2;
  c.getContext('2d')!.drawImage(img, x0, size - h, w, h);
  const cut = wingCutOf(src, wings);
  return { full: c, parts: splitWings(c, x0, w, cut, cut === DEFAULT_WING_CUT ? GUESSED_FOLD : WING_FOLD) };
}

/** the wing's scale for a beat `flap` (1 open … 0 folded), like the home's wflap (scaleX 1 → fold) */
export const wingScale = (flap: number, fold: number) => fold + (1 - fold) * Math.max(0, Math.min(1, flap));

/** the little gold-framed artwork a butterfly carries (`size` device px wide), the art fitted whole inside */
export function framedThumb(art: HTMLImageElement, size: number): HTMLCanvasElement {
  const a = iw(art) / Math.max(1, ih(art));
  const inner = size * 0.82;
  const w = a >= 1 ? inner : inner * a;
  const h = a >= 1 ? inner / a : inner;
  const pad = size * 0.09;
  const c = mk(w + pad * 2, h + pad * 2);
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, c.width, c.height);
  gr.addColorStop(0, '#fff2b0');
  gr.addColorStop(0.45, '#d9a43a');
  gr.addColorStop(1, '#8a5a12');
  g.fillStyle = gr;
  const r = pad * 0.9;
  g.beginPath();
  g.roundRect(0, 0, c.width, c.height, r);
  g.fill();
  g.fillStyle = '#3a240a';
  g.fillRect(pad - 1, pad - 1, w + 2, h + 2);
  g.drawImage(art, pad, pad, w, h);
  return c;
}

/**
 * Draw one butterfly with its artwork hanging under it on a thread. Like the Jupiter home: only the wings fold, around
 * their hinges at the body's edges; the body is drawn over them and only floats a little.
 */
export function drawFlyer(g: CanvasRenderingContext2D, s: FlyerSprite, x: number, y: number, flap: number, alpha: number, bob: number) {
  const w = s.wings.width;
  const h = s.wings.height;
  g.globalAlpha = alpha;
  if (s.art) {
    const aw = s.art.width;
    const ah = s.art.height;
    const ty = y + h * (s.maker ? 0.42 : 0.3);
    g.strokeStyle = 'rgba(255,240,200,.85)';
    g.lineWidth = Math.max(1, w * 0.012);
    g.beginPath();
    g.moveTo(x, y + h * 0.08);
    g.lineTo(x + Math.sin(bob) * aw * 0.06, ty);
    g.stroke();
    g.drawImage(s.art, x - aw / 2 + Math.sin(bob) * aw * 0.06, ty, aw, ah);
  }
  const p = s.parts;
  const left = x - w / 2;
  // the body floats a few px (the home's bodybob), the wings with it
  const top = y - h / 2 - h * 0.015 * (0.5 + 0.5 * Math.sin(bob * 1.7));
  const k = wingScale(flap, p.fold);
  g.save();
  g.translate(left + p.hl, top + p.hy);
  g.scale(k, 1);
  g.drawImage(p.left, -p.hl, -p.hy);
  g.restore();
  g.save();
  g.translate(left + p.hr, top + p.hy);
  g.scale(k, 1);
  g.drawImage(p.right, -p.hr, -p.hy);
  g.restore();
  // the body over both wings (a folding wing never covers the face)
  g.drawImage(p.body, left, top);
  g.globalAlpha = 1;
}

/** a soft round glow (a pre-made radial gradient) — under a butterfly so it reads against busy leaves */
export function glowSprite(colour: string, size: number): HTMLCanvasElement {
  const c = mk(size, size);
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  gr.addColorStop(0, colour);
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  return c;
}
