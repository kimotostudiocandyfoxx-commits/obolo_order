/**
 * The brush sprites (client 2026-12-13): painted white on clear by GPT-Image in sheets (design/style-ac/brush), cut apart
 * and packed into a few WebP atlases by design/style-ac/brush/tools/pack.py → public/brush/atlas.json.
 * A sprite is tinted ONCE per colour into its own small canvas (source-in) and cached: drawing it every frame is then a
 * plain drawImage — no filter, cheap on iPhone Safari.
 */
export type BrushKind =
  | 'bold'
  | 'mid'
  | 'thin'
  | 'dry'
  | 'glitter'
  | 'mote'
  | 'bloom'
  | 'sweep'
  | 'star'
  | 'rim'
  | 'knife'
  | 'trail'
  // the three moods (client 2026-12-13): 神秘的 smoke and runes, 魔法的 spirals, glyph circles and bursts, 神々しい rays, halos and feathers
  | 'smoke'
  | 'rune'
  | 'spiral'
  | 'glyph'
  | 'burst'
  | 'ray'
  | 'halo'
  | 'feather'
  // the world's moving elements (client 2026-12-13, ホームの動く部分も筆で): water, spray, flame, cloud, rain, snow, ember,
  // ripple, sparkle, aurora, veil
  | 'water'
  | 'spray'
  | 'flame'
  | 'cloud'
  | 'rain'
  | 'snow'
  | 'ember'
  | 'ripple'
  | 'sparkle'
  | 'aurora'
  | 'veil';

export interface BrushFrame {
  /** which atlas sheet */
  s: number;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: BrushKind;
}

export interface BrushManifest {
  version: number;
  sheets: { src: string; w: number; h: number }[];
  frames: Record<string, BrushFrame>;
  /** the tileable painted-canvas texture for the grade overlay */
  canvas?: string;
}

export interface BrushAtlas {
  manifest: BrushManifest;
  sheets: HTMLImageElement[];
  byKind: Record<BrushKind, string[]>;
  tint: (name: string, colour: string) => HTMLCanvasElement | null;
}

export const BRUSH_BASE = '/brush';

const KINDS: BrushKind[] = ['bold', 'mid', 'thin', 'dry', 'glitter', 'mote', 'bloom', 'sweep', 'star', 'rim', 'knife', 'trail', 'smoke', 'rune', 'spiral', 'glyph', 'burst', 'ray', 'halo', 'feather', 'water', 'spray', 'flame', 'cloud', 'rain', 'snow', 'ember', 'ripple', 'sparkle', 'aurora', 'veil'];

/** the frame names grouped by kind, each list sorted so a seed picks the same sprite every time */
export function groupByKind(frames: Record<string, BrushFrame>): Record<BrushKind, string[]> {
  const out = Object.fromEntries(KINDS.map((k) => [k, [] as string[]])) as Record<BrushKind, string[]>;
  for (const [name, f] of Object.entries(frames)) (out[f.kind] ??= []).push(name);
  for (const k of KINDS) out[k].sort();
  return out;
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((ok, no) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => ok(im);
    im.onerror = () => no(new Error(`brush sheet ${src}`));
    im.src = src;
  });

let cached: Promise<BrushAtlas> | null = null;

/** the shared atlas (loaded once per page) */
export function loadBrushAtlas(base = BRUSH_BASE): Promise<BrushAtlas> {
  if (cached) return cached;
  cached = (async () => {
    const manifest = (await (await fetch(`${base}/atlas.json`)).json()) as BrushManifest;
    const sheets = await Promise.all(manifest.sheets.map((s) => loadImage(`${base}/${s.src}`)));
    const tints = new Map<string, HTMLCanvasElement>();
    const tint = (name: string, colour: string) => {
      const key = `${name}|${colour}`;
      const hit = tints.get(key);
      if (hit) return hit;
      const f = manifest.frames[name];
      if (!f) return null;
      const c = document.createElement('canvas');
      c.width = f.w;
      c.height = f.h;
      const g = c.getContext('2d');
      if (!g) return null;
      g.drawImage(sheets[f.s], f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
      // keep the white paint's own light and dark (its bristle ridges) and lay the colour over it
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = colour;
      g.fillRect(0, 0, f.w, f.h);
      g.globalCompositeOperation = 'destination-in';
      g.drawImage(sheets[f.s], f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
      tints.set(key, c);
      return c;
    };
    return { manifest, sheets, byKind: groupByKind(manifest.frames), tint };
  })().catch((e) => {
    cached = null;
    throw e;
  });
  return cached;
}
