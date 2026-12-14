/**
 * The brush UI kit's ink shapes (client 2026-12-14: 全惑星を本番レベルに — UI を筆のタッチで): single brush strokes cut out
 * of the painted brush atlas (public/brush, design/style-ac/brush) into their own small white-on-clear WebP files in
 * public/brushui/, so CSS can use them as masks (tinted by a background colour: no canvas, no filter, cheap on iPhone).
 *  - slab: a thick block of paint (buttons, chips, panels' edges); `-v` the same turned upright
 *  - band: a long bold stroke (toasts, title bands, cut-ins)
 *  - dry: a dry scrape (tracks, outlines, a chip not chosen)
 *  - knife: a palette-knife stroke (the cut-in's leading edge)
 *  - bloom: an ink blot (round icon buttons)
 *  - glyph: a brush-drawn circle of runes (spinner, reward)
 *  - star / trail / halo: the press splash, the coach's pointer, a soft ring
 * [width, height] of each file (px), measured when cut (design/quality/README: tools/cut.py).
 */
export const SPRITES = {
  'slab-0': [288, 118],
  'slab-0-v': [118, 288],
  'slab-1': [288, 97],
  'slab-1-v': [97, 288],
  'slab-2': [288, 97],
  'slab-2-v': [97, 288],
  'slab-3': [288, 135],
  'slab-3-v': [135, 288],
  'slab-4': [288, 88],
  'slab-4-v': [88, 288],
  'slab-5': [288, 110],
  'slab-5-v': [110, 288],
  'band-0': [399, 59],
  'band-1': [400, 53],
  'band-2': [400, 74],
  'band-3': [400, 59],
  'dry-0': [320, 87],
  'dry-1': [320, 91],
  'dry-2': [320, 95],
  'dry-3': [320, 116],
  'dry-4': [320, 106],
  'knife-0': [320, 118],
  'knife-1': [320, 141],
  'knife-2': [320, 126],
  'knife-3': [320, 159],
  'bloom-0': [301, 242],
  'bloom-1': [300, 254],
  'bloom-2': [302, 241],
  'bloom-3': [304, 236],
  'glyph-0': [391, 408],
  'glyph-1': [410, 400],
  'glyph-2': [393, 402],
  'star-0': [86, 90],
  'star-1': [81, 89],
  'star-2': [87, 91],
  'star-3': [83, 88],
  'trail-0': [400, 76],
  'trail-1': [400, 73],
  'trail-2': [400, 88],
  'halo-0': [307, 205],
  'halo-1': [303, 216],
} as const satisfies Record<string, readonly [number, number]>;

export type SpriteName = keyof typeof SPRITES;
export const SPRITE_BASE = '/brushui';
export const spriteUrl = (n: SpriteName) => `${SPRITE_BASE}/${n}.webp`;
export const spriteAspect = (n: SpriteName) => SPRITES[n][0] / SPRITES[n][1];

/** the files of one family, in order (`slab` → slab-0 … slab-5; never the `-v` turned ones) */
export function family(kind: 'slab' | 'band' | 'dry' | 'knife' | 'bloom' | 'glyph' | 'star' | 'trail' | 'halo'): SpriteName[] {
  return (Object.keys(SPRITES) as SpriteName[]).filter((k) => k.startsWith(`${kind}-`) && !k.endsWith('-v'));
}

/** a small stable hash (FNV-1a) → 0..1, so the same label always gets the same stroke */
export function hash01(key: string): number {
  let h = 2166136261;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
}

/** the stroke of a family for a key (a label, an id): the same every time */
export function pick(kind: Parameters<typeof family>[0], key: string): SpriteName {
  const f = family(kind);
  return f[Math.floor(hash01(key) * f.length) % f.length];
}

/** the part of a stroke kept whole at each end when it is laid along a wider box (the middle stretches only along) */
export const CAP = 0.18;

/**
 * A stroke laid along a box of height `h` px without ever being squashed: the two ends at the stroke's own shape (scaled
 * by the height only), the middle stretched along its length only (paint drawn along a line still reads as paint).
 * Returns the width of each end cap in px.
 */
export const capWidth = (n: SpriteName, h: number) => Math.round(CAP * h * spriteAspect(n) * 100) / 100;
