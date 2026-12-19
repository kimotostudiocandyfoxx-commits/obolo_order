import { ensureGlyphs } from './fonts';
import { counterOpenness } from '@/lib/text/counters';

/**
 * How the words on uchiwa fans and sail banners are painted (owner 2026-12-19: "the words look cheap, and cheap words make everything look cheap").
 * ONE painter for the meadow fans, the sky fans and Mercury's sails (canvas 2D, rasterized once into the card / sail atlas).
 *   ?textfx=old | a | b      old = cream halo + thin ink stroke + flat fill (what shipped)
 *                            a   = sharper + outlined: warm-brown ink outline around the glyphs (an even, round-joined stroke under a deep fill), cream halo outside it,
 *                                  a soft paper shading under the word and a very light painted drop shadow
 *                            b   = a + brush: the outline wobbles a little (two slightly offset passes, like an inked line) and the fill has dry-brush breaks
 *                                  (tiny specks of the paper colour punched out of it, denser toward the glyph edges)
 *   ?textfx=c|d|e|f           R131 (owner: the outline filled the counters of メ カ ペ ン 画 ス ケ ボ ー): the outline lies UNDER the fill and only grows outward a hair, letters tracked 0.04 em.
 *                             c clean fill   d thin dark line under the fill (faux-bold, counters open; THE DEFAULT)   e cream sticker edge + thin line   f soft translucent brown edge
 *   ?textfont=yusei | kaisei | zenmaru | yujiboku | mochiy | kurenaido   yusei = Yusei Magic (JupiterWord, default), kaisei = Kaisei Decol Bold (the frame titles),
 *                             zenmaru = Zen Maru Gothic Bold, yujiboku = Yuji Boku (brush), mochiy = Mochiy Pop One, kurenaido = Zen Kurenaido (all OFL, full JIS slices)
 * Sharpness: every word is rasterized at the size it is shown at x the atlas scale (the atlases are built at 2x the on-screen size of their cells) and
 * the glyph edges are drawn with round joins; no glow, no blur.
 */
export type TextFx = 'old' | 'a' | 'b' | 'c' | 'd' | 'e' | 'f';
export type TextFont = 'yusei' | 'kaisei' | 'zenmaru' | 'yujiboku' | 'mochiy' | 'kurenaido';
export const TEXT_FXS: TextFx[] = ['old', 'a', 'b', 'c', 'd', 'e', 'f'];
export const TEXT_FONTS: TextFont[] = ['yusei', 'kaisei', 'zenmaru', 'yujiboku', 'mochiy', 'kurenaido'];
/** the shipped default: set by the owner's pick from the comparison sheet */
export const DEFAULT_TEXTFX: TextFx = 'd';
export const DEFAULT_TEXTFONT: TextFont = 'yusei';
const q = (k: string) => (typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get(k));
export const textfxOf = (): TextFx => { const v = q('textfx'); return (TEXT_FXS as string[]).includes(v ?? '') ? (v as TextFx) : DEFAULT_TEXTFX; };
export const textfontOf = (): TextFont => { const v = q('textfont'); return (TEXT_FONTS as string[]).includes(v ?? '') ? (v as TextFont) : DEFAULT_TEXTFONT; };

const FALLBACK = '"M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif';
const FAM: Record<TextFont, { family: string; weight: number }> = {
  yusei: { family: 'JupiterWord', weight: 800 }, kaisei: { family: 'JupiterTitle', weight: 700 },
  zenmaru: { family: 'JupiterZenMaru', weight: 700 }, yujiboku: { family: 'JupiterYujiBoku', weight: 400 }, mochiy: { family: 'JupiterMochiy', weight: 400 }, kurenaido: { family: 'JupiterKurenaido', weight: 400 },
};
export const wordFontSpec = (px: number, font: TextFont = textfontOf()) => `${FAM[font].weight} ${px}px "${FAM[font].family}", ${FALLBACK}`;
/** loads the slices these exact words need (both faces when comparing); canvases call it BEFORE measuring / drawing */
export async function ensureWords(words: string[], font: TextFont = textfontOf()) {
  const t = words.join('') || 'あ';
  await Promise.all([ensureGlyphs(FAM[font].family, FAM[font].weight, t), ...(ADAPT_DEFAULT && font === DEFAULT_TEXTFONT ? [ensureGlyphs(FAM.zenmaru.family, FAM.zenmaru.weight, t)] : [])]);
}

/** adaptive per-word treatment is on unless the URL pins a look (?textfx / ?textfont) or says ?textadapt=off */
const ADAPT_DEFAULT = typeof window === 'undefined' ? false : !new URLSearchParams(window.location.search).has('textfx') && !new URLSearchParams(window.location.search).has('textfont') && new URLSearchParams(window.location.search).get('textadapt') !== 'off';
const INK = '#3a2312', OUTLINE = '#7a4e2a', HALO = 'rgba(255,250,238,0.96)';
let seedN = 1;
const rnd = () => ((seedN = (Math.imul(seedN, 1664525) + 1013904223) >>> 0) / 4294967296);

/**
 * paints `lines` centred on (0, ly(k)) of the CURRENT transform with the current treatment; `fs` is the font size in px; `ink` is the fill colour of the
 * `old` look (the new looks use the deep ink). Returns nothing; leaves the context state as it found it.
 */
export function paintWord(g: CanvasRenderingContext2D, lines: string[], fs: number, ly: (k: number) => number, opts: { fx?: TextFx; font?: TextFont; ink?: string; seed?: number; /** extra letter spacing in em (default 0.04) */ track?: number; /** pick the treatment per word by the counter-openness score at on-screen size (default on unless ?textfx / ?textfont is given) */ adapt?: boolean } = {}) {
  let fx = opts.fx ?? textfxOf(), font = opts.font ?? textfontOf(), track = opts.track;
  if ((opts.adapt ?? ADAPT_DEFAULT) && opts.fx == null && opts.font == null && fx === DEFAULT_TEXTFX && font === DEFAULT_TEXTFONT) ({ fx, font, track } = pickTreatment(lines, fs));
  g.save();
  g.font = wordFontSpec(fs, font);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.miterLimit = 2;
  if (fx === 'old') {
    const ink = opts.ink ?? '#4a3020';
    g.lineWidth = Math.max(3, fs * 0.14);
    g.strokeStyle = HALO;
    lines.forEach((l, k) => g.strokeText(l, 0, ly(k)));
    g.lineWidth = Math.max(1.5, fs * 0.045);
    g.strokeStyle = ink;
    lines.forEach((l, k) => g.strokeText(l, 0, ly(k)));
    g.fillStyle = ink;
    lines.forEach((l, k) => g.fillText(l, 0, ly(k)));
    g.restore();
    return;
  }
  if (fx === 'c' || fx === 'd' || fx === 'e' || fx === 'f') {
    // R131 (owner: the outline filled the counters of メ カ ペ ン 画 ス ケ ボ ー): the outline lies UNDER the fill and only grows OUTWARD a hair; letters are tracked a little apart.
    //  c = clean fill, no stroke      d = thin brown line under the fill      e = cream sticker edge (cream on the cream face = invisible) + thin brown line
    //  f = soft hand-painted: a translucent brown edge under a slightly warm ink
    const trk = fs * (track ?? 0.04);
    const draw = (fn: (ch: string, x: number, y: number) => void) => lines.forEach((l, k) => {
      const cs = [...l], ws = cs.map((c) => g.measureText(c).width), tot = ws.reduce((a, b) => a + b, 0) + trk * (cs.length - 1);
      let x = -tot / 2;
      cs.forEach((c, j) => { fn(c, x + ws[j] / 2, ly(k)); x += ws[j] + trk; });
    });
    if (fx === 'e') { g.strokeStyle = 'rgba(255,250,238,1)'; g.lineWidth = fs * 0.2; draw((c, x, y) => g.strokeText(c, x, y)); }
    if (fx === 'd' || fx === 'e') { g.strokeStyle = fx === 'd' ? '#4a2c18' : OUTLINE; g.lineWidth = fs * (fx === 'd' ? 0.075 : 0.06); draw((c, x, y) => g.strokeText(c, x, y)); }
    if (fx === 'f') { g.strokeStyle = 'rgba(122,78,42,0.5)'; g.lineWidth = fs * 0.07; draw((c, x, y) => g.strokeText(c, x, y)); }
    g.fillStyle = fx === 'f' ? '#4a2c18' : INK;
    draw((c, x, y) => g.fillText(c, x, y));
    g.restore();
    return;
  }
  // measure the word box for the paper shading and the offscreen layer
  const wmax = Math.max(...lines.map((l) => g.measureText(l).width));
  const hh = (lines.length + 0.5) * fs * 1.1;
  // a soft paper shading under the word (a warm cream, no glow: it is darker at the edge, not lighter)
  const cy = (ly(0) + ly(lines.length - 1)) / 2;
  const sh = g.createRadialGradient(0, cy, fs * 0.2, 0, cy, Math.max(wmax, hh) * 0.62);
  sh.addColorStop(0, 'rgba(255,246,222,0.55)');
  sh.addColorStop(1, 'rgba(255,246,222,0)');
  g.fillStyle = sh;
  g.beginPath();
  g.ellipse(0, cy, wmax * 0.62 + fs * 0.3, hh * 0.62, 0, 0, Math.PI * 2);
  g.fill();
  const ow = Math.ceil(wmax + fs * 1.2), oh = Math.ceil(hh + fs * 0.9);
  const off = document.createElement('canvas');
  off.width = ow;
  off.height = oh;
  const o = off.getContext('2d')!;
  o.font = g.font;
  o.textAlign = 'center';
  o.textBaseline = 'middle';
  o.lineJoin = 'round';
  o.miterLimit = 2;
  o.translate(ow / 2, oh / 2 - cy);
  const each = (fn: (l: string, k: number) => void) => lines.forEach((l, k) => fn(l, k));
  // light painted drop shadow (warm brown, a short offset, no blur)
  o.fillStyle = 'rgba(110,70,30,0.28)';
  each((l, k) => o.fillText(l, fs * 0.03, ly(k) + fs * 0.05));
  // the cream halo, the brown outline (b: two passes, offset a hair, like an inked line), the deep fill
  o.strokeStyle = HALO;
  o.lineWidth = fs * 0.2;
  each((l, k) => o.strokeText(l, 0, ly(k)));
  o.strokeStyle = OUTLINE;
  if (fx === 'b') {
    seedN = (opts.seed ?? 7) * 2654435761 >>> 0;
    for (const [dx, dy, w] of [[-0.01, 0.008, 0.11], [0.012, -0.006, 0.1]] as const) { o.lineWidth = fs * w; each((l, k) => o.strokeText(l, fs * dx, ly(k) + fs * dy)); }
  } else {
    o.lineWidth = fs * 0.1;
    each((l, k) => o.strokeText(l, 0, ly(k)));
  }
  o.fillStyle = INK;
  each((l, k) => o.fillText(l, 0, ly(k)));
  if (fx === 'b') {
    // dry-brush: tiny specks of the paper colour punched out of the glyphs, in the direction of the stroke (short horizontal dashes), a few more near the edges
    o.globalCompositeOperation = 'destination-out';
    const n = Math.round(wmax * hh * 0.0035);
    for (let i = 0; i < n; i++) {
      const x = (rnd() - 0.5) * wmax * 1.05, y = cy + (rnd() - 0.5) * hh * 0.9, L = fs * (0.04 + rnd() * 0.1);
      o.fillStyle = `rgba(0,0,0,${0.25 + rnd() * 0.3})`;
      o.fillRect(x, y, L, Math.max(0.7, fs * 0.012));
    }
    o.globalCompositeOperation = 'source-over';
  }
  g.drawImage(off, -ow / 2, cy - oh / 2);
  g.restore();
}

/**
 * Dense kanji (激辛 味噌 二郎系 画 麺 醤油 豚骨 ...) crush at fan size (owner 12/19). A word is scored at the size it is SHOWN at (the atlas is minified ~4x): the share of
 * the glyph holes / gaps that stay paper-light (lib/text/counters.ts). The look goes down this list to the first that keeps the counters open (>= OPEN_MIN),
 * else to the most open one: Yusei + thin line (the default look) -> Yusei clean -> Zen Maru Bold clean -> Zen Maru Bold clean, tracked wider.
 */
export type Treatment = { fx: TextFx; font: TextFont; track?: number };
export const TREATMENTS: Treatment[] = [{ fx: 'd', font: 'yusei' }, { fx: 'c', font: 'yusei' }, { fx: 'c', font: 'zenmaru' }, { fx: 'c', font: 'zenmaru', track: 0.1 }];
export const OPEN_MIN = 0.5;
/** the on-screen size of a fan word relative to its atlas size (a 512 px cell shown ~110-130 px wide) */
export const SHOWN_K = 0.24;
const PICK_CACHE = new Map<string, Treatment>();

/** counter openness of `lines` painted with treatment `t`, rendered 3x and minified to `px` (what the mips do) */
export function scoreTreatment(lines: string[], px: number, t: Treatment): number {
  const SS = 3, fs = px * SS, trk = fs * (t.track ?? 0.04);
  return lastScore(lines, px, fs, t, trk);
}
let scratch: HTMLCanvasElement | null = null;
function lastScore(lines: string[], px: number, fs: number, t: Treatment, trk: number): number {
  const SS = 3;
  const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const probe = (scratch ??= mk(8, 8)).getContext('2d')!;
  probe.font = wordFontSpec(fs, t.font);
  const wmax = Math.max(...lines.map((l) => [...l].reduce((a, c) => a + probe.measureText(c).width + trk, -trk)));
  const W = Math.ceil(wmax + fs * 0.6), H = Math.ceil(lines.length * fs * 1.15 + fs * 0.5);
  const w = Math.ceil(W / SS), h = Math.ceil(H / SS);
  const draw = (mode: 'ref' | 'fin') => {
    const big = mk(W, H), g = big.getContext('2d')!;
    g.fillStyle = '#f7ecd2';
    g.fillRect(0, 0, W, H);
    g.translate(W / 2, H / 2);
    const ly = (k: number) => (k - (lines.length - 1) / 2) * fs * 1.15;
    if (mode === 'ref') {
      g.font = wordFontSpec(fs, t.font);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#000';
      lines.forEach((l, k) => {
        const cs = [...l], ws = cs.map((c) => g.measureText(c).width), tot = ws.reduce((a, b) => a + b, 0) + trk * (cs.length - 1);
        let x = -tot / 2;
        cs.forEach((c, j) => { g.fillText(c, x + ws[j] / 2, ly(k)); x += ws[j] + trk; });
      });
    } else paintWord(g, lines, fs, ly, { fx: t.fx, font: t.font, track: t.track, adapt: false });
    const sm = mk(w, h), sg = sm.getContext('2d', { willReadFrequently: true })!;
    sg.imageSmoothingQuality = 'high';
    sg.drawImage(big, 0, 0, w, h);
    return sg.getImageData(0, 0, w, h).data;
  };
  const a = draw('ref'), b = draw('fin');
  const m = new Uint8Array(w * h), l = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) { m[i] = a[i * 4] < 110 ? 1 : 0; l[i] = b[i * 4] > 215 && b[i * 4 + 1] > 200 ? 1 : 0; }
  return counterOpenness(m, l, w, h, Math.max(1, Math.round(px * 0.08))).openness;
}

/** the treatment for a word at atlas font size `fs` (cached per word + size) */
export function pickTreatment(lines: string[], fs: number): Treatment {
  const px = Math.max(18, Math.round(fs * SHOWN_K)), key = lines.join('/') + '|' + px;
  const hit = PICK_CACHE.get(key);
  if (hit) return hit;
  let best = TREATMENTS[0], bs = -1;
  for (const t of TREATMENTS) {
    const sc = scoreTreatment(lines, px, t);
    if (sc > bs) (bs = sc), (best = t);
    if (sc >= OPEN_MIN) { best = t; break; }
  }
  PICK_CACHE.set(key, best);
  return best;
}
