'use client';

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
export const SEATS = {
  side: { cx: 0.585, waistY: 0.43, cutY: 0.415, shoulder: 0.22 },
  rear: { cx: 0.5, waistY: 0.47, cutY: 0.462, shoulder: 0.2 },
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
  wings: HTMLCanvasElement;
  /** the framed artwork it carries (null: still loading) */
  art: HTMLCanvasElement | null;
}

/** a butterfly (`size` device px) — the flap is drawn at blit time by squeezing its width around the body */
export function wingSprite(img: HTMLImageElement, size: number): HTMLCanvasElement {
  const c = mk(size, size);
  c.getContext('2d')!.drawImage(img, 0, 0, size, size);
  return c;
}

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

/** draw one butterfly with its artwork hanging under it on a thread; `flap` 0…1 squeezes the wings */
export function drawFlyer(g: CanvasRenderingContext2D, s: FlyerSprite, x: number, y: number, flap: number, alpha: number, bob: number) {
  const w = s.wings.width;
  const h = s.wings.height;
  g.globalAlpha = alpha;
  if (s.art) {
    const aw = s.art.width;
    const ah = s.art.height;
    const ty = y + h * 0.3;
    g.strokeStyle = 'rgba(255,240,200,.85)';
    g.lineWidth = Math.max(1, w * 0.012);
    g.beginPath();
    g.moveTo(x, y + h * 0.08);
    g.lineTo(x + Math.sin(bob) * aw * 0.06, ty);
    g.stroke();
    g.drawImage(s.art, x - aw / 2 + Math.sin(bob) * aw * 0.06, ty, aw, ah);
  }
  const sx = 0.42 + 0.58 * flap;
  g.drawImage(s.wings, 0, 0, w, h, x - (w * sx) / 2, y - h / 2, w * sx, h);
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
