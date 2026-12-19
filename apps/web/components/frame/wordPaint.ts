import { ensureGlyphs } from './fonts';

/**
 * How the words on uchiwa fans and sail banners are painted (owner 2026-12-19: "the words look cheap, and cheap words make everything look cheap").
 * ONE painter for the meadow fans, the sky fans and Mercury's sails (canvas 2D, rasterized once into the card / sail atlas).
 *   ?textfx=old | a | b      old = cream halo + thin ink stroke + flat fill (what shipped)
 *                            a   = sharper + outlined: warm-brown ink outline around the glyphs (an even, round-joined stroke under a deep fill), cream halo outside it,
 *                                  a soft paper shading under the word and a very light painted drop shadow
 *                            b   = a + brush: the outline wobbles a little (two slightly offset passes, like an inked line) and the fill has dry-brush breaks
 *                                  (tiny specks of the paper colour punched out of it, denser toward the glyph edges)
 *   ?textfont=yusei | kaisei  yusei = Yusei Magic (JupiterWord), kaisei = Kaisei Decol Bold (JupiterTitle, the face of the frame titles)
 * Sharpness: every word is rasterized at the size it is shown at x the atlas scale (the atlases are built at 2x the on-screen size of their cells) and
 * the glyph edges are drawn with round joins; no glow, no blur.
 */
export type TextFx = 'old' | 'a' | 'b';
export type TextFont = 'yusei' | 'kaisei';
/** the shipped default: set by the owner's pick from the comparison sheet */
export const DEFAULT_TEXTFX: TextFx = 'b';
export const DEFAULT_TEXTFONT: TextFont = 'kaisei';
const q = (k: string) => (typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get(k));
export const textfxOf = (): TextFx => { const v = q('textfx'); return v === 'old' || v === 'a' || v === 'b' ? v : DEFAULT_TEXTFX; };
export const textfontOf = (): TextFont => { const v = q('textfont'); return v === 'yusei' || v === 'kaisei' ? v : DEFAULT_TEXTFONT; };

const FALLBACK = '"M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif';
const FAM: Record<TextFont, { family: string; weight: number }> = { yusei: { family: 'JupiterWord', weight: 800 }, kaisei: { family: 'JupiterTitle', weight: 700 } };
export const wordFontSpec = (px: number, font: TextFont = textfontOf()) => `${FAM[font].weight} ${px}px "${FAM[font].family}", ${FALLBACK}`;
/** loads the slices these exact words need (both faces when comparing); canvases call it BEFORE measuring / drawing */
export async function ensureWords(words: string[], font: TextFont = textfontOf()) {
  await ensureGlyphs(FAM[font].family, FAM[font].weight, words.join('') || 'あ');
}

const INK = '#3a2312', OUTLINE = '#7a4e2a', HALO = 'rgba(255,250,238,0.96)';
let seedN = 1;
const rnd = () => ((seedN = (Math.imul(seedN, 1664525) + 1013904223) >>> 0) / 4294967296);

/**
 * paints `lines` centred on (0, ly(k)) of the CURRENT transform with the current treatment; `fs` is the font size in px; `ink` is the fill colour of the
 * `old` look (the new looks use the deep ink). Returns nothing; leaves the context state as it found it.
 */
export function paintWord(g: CanvasRenderingContext2D, lines: string[], fs: number, ly: (k: number) => number, opts: { fx?: TextFx; font?: TextFont; ink?: string; seed?: number } = {}) {
  const fx = opts.fx ?? textfxOf(), font = opts.font ?? textfontOf();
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
