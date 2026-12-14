/**
 * Neptune's own ink (stage 2 polish, client 2026-12-14: 海王星 — その惑星らしい筆のエフェクト、グローなし).
 *
 * Neptune is deep water, bubbles and currents, so its effects are painted, not lit: bubbles are small brush rings
 * (pearl and aqua paint, the atlas's `halo` strokes), the light under a cabinet is a pool of watery ink blots in its
 * colour, the sea's motes are paint flecks, the sonar is a ring brushed round and round, and the current is a long dry
 * stroke drifting by. Every mark is one stroke of the brush atlas (public/brushui, white on clear) tinted once into a small
 * canvas and drawn with plain `source-over` at a uniform scale — never stretched, never additive (no glow).
 */

const SPRITES = ['halo-0', 'halo-1', 'bloom-0', 'bloom-1', 'bloom-2', 'star-0', 'star-2', 'trail-0', 'trail-1', 'dry-2'] as const;
type SpriteId = (typeof SPRITES)[number];

/** Neptune's ink: abyss, deep teal, the sea's aqua, pearl foam */
export const NEPTUNE_INK = { abyss: '#0b2a4a', teal: '#2fa3b8', aqua: '#8fe3ee', pearl: '#effdff' } as const;

const cache = new Map<string, HTMLCanvasElement>();
const loads = new Map<SpriteId, Promise<HTMLImageElement | null>>();

function load(id: SpriteId): Promise<HTMLImageElement | null> {
  let p = loads.get(id);
  if (!p) {
    p = new Promise((res) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => res(im);
      im.onerror = () => res(null);
      im.src = `/brushui/${id}.webp`;
    });
    loads.set(id, p);
  }
  return p;
}

/** one stroke tinted into its own small canvas (made once per sprite, colour and size) */
export function tintStroke(im: HTMLImageElement, id: string, colour: string, max = 96): HTMLCanvasElement {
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

export interface NeptuneInkArt {
  /** bubbles: brush rings in pearl / aqua */
  bubbles: HTMLCanvasElement[];
  /** the sonar's ring (a big brushed ring, aqua) */
  rings: HTMLCanvasElement[];
  /** ink blots in the sea's teal (a cabinet's colour pool is tinted on demand: `blot`) */
  blots: HTMLCanvasElement[];
  /** paint flecks (marine snow, motes) */
  flecks: HTMLCanvasElement[];
  /** long dry strokes: the current drifting by */
  currents: HTMLCanvasElement[];
  /** a blot tinted in any colour (cached) */
  blot: (colour: string, i?: number) => HTMLCanvasElement | null;
}

/** Neptune's marks (resolves even if a file is missing: fewer marks) */
export async function loadNeptuneInk(): Promise<NeptuneInkArt> {
  const ims = await Promise.all(SPRITES.map((id) => load(id)));
  const by = new Map<SpriteId, HTMLImageElement>();
  SPRITES.forEach((id, i) => ims[i] && by.set(id, ims[i]!));
  const bubbles: HTMLCanvasElement[] = [];
  const rings: HTMLCanvasElement[] = [];
  const blots: HTMLCanvasElement[] = [];
  const flecks: HTMLCanvasElement[] = [];
  const currents: HTMLCanvasElement[] = [];
  for (const id of ['halo-0', 'halo-1'] as const) {
    const im = by.get(id);
    if (!im) continue;
    for (const c of [NEPTUNE_INK.pearl, NEPTUNE_INK.aqua, NEPTUNE_INK.pearl]) bubbles.push(tintStroke(im, id, c, 48));
    rings.push(tintStroke(im, id, NEPTUNE_INK.aqua, 256));
  }
  for (const id of ['bloom-0', 'bloom-1', 'bloom-2'] as const) {
    const im = by.get(id);
    if (im) blots.push(tintStroke(im, id, NEPTUNE_INK.teal, 160));
  }
  for (const id of ['star-0', 'star-2'] as const) {
    const im = by.get(id);
    if (im) for (const c of [NEPTUNE_INK.pearl, NEPTUNE_INK.aqua]) flecks.push(tintStroke(im, id, c, 24));
  }
  const dryIm = by.get('dry-2');
  if (dryIm) flecks.push(tintStroke(dryIm, 'dry-2', NEPTUNE_INK.pearl, 20));
  for (const id of ['trail-0', 'trail-1'] as const) {
    const im = by.get(id);
    if (im) for (const c of [NEPTUNE_INK.aqua, NEPTUNE_INK.pearl]) currents.push(tintStroke(im, id, c, 360));
  }
  const bloomIms = (['bloom-0', 'bloom-1', 'bloom-2'] as const).map((id) => [id, by.get(id)] as const).filter((e) => !!e[1]);
  const blot = (colour: string, i = 0) => {
    if (!bloomIms.length) return null;
    const [id, im] = bloomIms[i % bloomIms.length];
    return tintStroke(im!, id, colour, 160);
  };
  return { bubbles, rings, blots, flecks, currents, blot };
}

/** draw one mark centred at (x, y), `size` px across its longer side, turned by `rot` — uniform scale only */
export function drawMark(ctx: CanvasRenderingContext2D, c: HTMLCanvasElement, x: number, y: number, size: number, rot = 0, alpha = 1) {
  if (alpha <= 0.003 || size < 0.5) return;
  const k = size / Math.max(c.width, c.height);
  const w = c.width * k;
  const h = c.height * k;
  ctx.globalAlpha = alpha;
  if (rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.drawImage(c, -w / 2, -h / 2, w, h);
    ctx.restore();
  } else ctx.drawImage(c, x - w / 2, y - h / 2, w, h);
}

/** a stable pseudo-random 0..1 for index i (so marks keep their own look frame to frame) */
export const inkHash = (i: number) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
