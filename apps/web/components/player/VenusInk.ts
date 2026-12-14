/**
 * Venus's own ink (stage 2 polish, client 2026-12-14: 金星 — その惑星らしい筆のエフェクト、グローなし).
 *
 * Venus is a sunset above a sea of clouds, gilded swirls and a radio, so its effects are paint on paper, never light:
 * sound comes out of the radio as small petals of rose, peach and cream paint with gilt flecks curling up on the beat;
 * a sound wave on the cloud sea is a line of brush dabs in its maker's colour; your board throws cream paint, not a
 * glowing spray. Every dab is one stroke cut out of the brush atlas (public/brushui, white on clear), tinted once into a
 * small canvas and drawn with plain `source-over` at a uniform scale — never stretched, never additive.
 * The particle system itself is Pluto's (`InkTrail`), shared: only the strokes and the colours are Venus's.
 */
import { InkTrail, type InkArt } from './PlutoInk';

export { InkTrail };
export type { InkArt };

const SPRITES = ['dry-0', 'dry-1', 'dry-3', 'band-0', 'band-2', 'star-0', 'star-1', 'bloom-0', 'bloom-2'] as const;
type SpriteId = (typeof SPRITES)[number];

/** Venus's paint: the sunset's rose and peach, cream cloud, the gilt of the radio and the swirls, a plum for body */
export const VENUS_INK = { plum: '#6e2a52', rose: '#f08aa4', peach: '#ffbe8a', cream: '#fff1dc', gilt: '#f3cf7a', dusk: '#b0527a' } as const;

const cache = new Map<string, HTMLCanvasElement>();
const loads = new Map<SpriteId, Promise<HTMLImageElement | null>>();
const images = new Map<SpriteId, HTMLImageElement>();

function load(id: SpriteId): Promise<HTMLImageElement | null> {
  let p = loads.get(id);
  if (!p) {
    p = new Promise((res) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => (images.set(id, im), res(im));
      im.onerror = () => res(null);
      im.src = `/brushui/${id}.webp`;
    });
    loads.set(id, p);
  }
  return p;
}

/** one stroke tinted into its own small canvas (made once per sprite, colour and size) */
function tinted(im: HTMLImageElement, id: string, colour: string, max = 96): HTMLCanvasElement {
  const key = `${id}|${colour}|${max}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(im.naturalWidth * k));
  c.height = Math.max(1, Math.round(im.naturalHeight * k));
  const x = c.getContext('2d')!;
  x.drawImage(im, 0, 0, c.width, c.height);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = colour;
  x.fillRect(0, 0, c.width, c.height);
  cache.set(key, c);
  return c;
}

/** the petals and flecks, tinted in Venus's paint (+ the maker's colour); resolves even if a file is missing */
export async function loadVenusInk(accent?: string): Promise<InkArt> {
  await Promise.all(SPRITES.map((id) => load(id)));
  const dabs: HTMLCanvasElement[] = [];
  const stars: HTMLCanvasElement[] = [];
  const paint = [VENUS_INK.rose, VENUS_INK.peach, VENUS_INK.cream, VENUS_INK.cream, VENUS_INK.dusk, accent ?? VENUS_INK.rose];
  for (const id of ['dry-0', 'dry-1', 'dry-3', 'bloom-0', 'bloom-2'] as const) {
    const im = images.get(id);
    if (im) for (const c of paint) dabs.push(tinted(im, id, c));
  }
  for (const id of ['star-0', 'star-1'] as const) {
    const im = images.get(id);
    if (im) for (const c of [VENUS_INK.gilt, VENUS_INK.cream, VENUS_INK.gilt]) stars.push(tinted(im, id, c, 48));
  }
  return { dabs, stars };
}

/**
 * Strokes for painting a line in one colour (a sound wave on the cloud sea, a beacon's pennant): band and dry strokes
 * tinted once; [] until the atlas has loaded (call `loadVenusInk` first).
 */
export function strokesIn(colour: string, max = 72): HTMLCanvasElement[] {
  const out: HTMLCanvasElement[] = [];
  for (const id of ['band-0', 'band-2', 'dry-1', 'dry-3'] as const) {
    const im = images.get(id);
    if (im) out.push(tinted(im, id, colour, max));
  }
  return out;
}

/** one gilt or cream fleck (the cloud sea's glints): the same strokes as the stars, small */
export function flecks(): HTMLCanvasElement[] {
  const out: HTMLCanvasElement[] = [];
  for (const id of ['star-0', 'star-1', 'dry-0'] as const) {
    const im = images.get(id);
    if (im) for (const c of [VENUS_INK.gilt, VENUS_INK.cream]) out.push(tinted(im, id, c, 40));
  }
  return out;
}

/**
 * Paint a line through points with brush dabs (each dab turned along the line, a uniform scale, `source-over`).
 * `w` the stroke's width in px; `alpha` its strength. A few dozen drawImage calls: cheap.
 */
export function paintLine(ctx: CanvasRenderingContext2D, pts: readonly { x: number; y: number }[], strokes: readonly HTMLCanvasElement[], w: number, alpha: number, seed = 1, clip?: { w: number; h: number }) {
  if (pts.length < 2 || !strokes.length || alpha <= 0.01) return;
  const prev = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'source-over';
  // one matrix set per dab (no save/restore: the hot path of the surf's waves)
  const base = ctx.getTransform();
  let s = seed | 0 || 1;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const pad = w * 3;
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1];
    const b = pts[k];
    // segments off the screen are not painted
    if (clip && ((a.x < -pad && b.x < -pad) || (a.x > clip.w + pad && b.x > clip.w + pad) || (a.y < -pad && b.y < -pad) || (a.y > clip.h + pad && b.y > clip.h + pad))) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.5) continue;
    const ang = Math.atan2(dy, dx);
    // one dab per ~1.2 of the width along the segment: the dabs (1.5–2.1 widths long) overlap into a painted line
    const steps = Math.max(1, Math.round(len / (w * 1.2)));
    for (let i = 0; i < steps; i++) {
      const u = (i + 0.5) / steps;
      const img = strokes[Math.floor(rnd() * strokes.length)];
      const sw = w * (1.5 + rnd() * 0.6);
      const sh = sw * (img.height / img.width);
      const r = ang + (rnd() - 0.5) * 0.18;
      const c = Math.cos(r);
      const sn = Math.sin(r);
      const x = a.x + dx * u;
      const y = a.y + dy * u;
      ctx.globalAlpha = alpha * (0.75 + rnd() * 0.25);
      ctx.setTransform(base.a * c + base.c * sn, base.b * c + base.d * sn, base.a * -sn + base.c * c, base.b * -sn + base.d * c, base.a * x + base.c * y + base.e, base.b * x + base.d * y + base.f);
      ctx.drawImage(img, -sw / 2, -sh / 2, sw, sh);
    }
  }
  ctx.setTransform(base);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = prev;
}
