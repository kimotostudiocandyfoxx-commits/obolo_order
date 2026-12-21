import { OUTLINE, boundaryPoints, discOffsets, groundMark, strokeDabs } from '@/lib/moon3d/holoOutline';

/** the people card layout inside one atlas cell (256 x 384): the figure sits at FIG (a margin for the sticker border, a strip below the feet for the ground mark) */
export const CARD = { w: 256, h: 384, k: 0.86, x: 18, y: 8 };
const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/**
 * Paints one person card: `fig` is the figure canvas (the chibi, drawn inside CARD's figure box); returns the OUTLINE canvas: red = the cream sticker border (the silhouette dilated by OUTLINE.sticker),
 * green = the dry-brush contour dabs on its edge and the short brush ground mark under the feet. The shader colours both (cream; gold / ink) and wobbles the sampling a little.
 */
export function paintOutline(fig: HTMLCanvasElement, seed: number): HTMLCanvasElement {
  const { w, h } = CARD;
  const sil = mk(w, h), sg = sil.getContext('2d')!;
  sg.drawImage(fig, 0, 0); sg.globalCompositeOperation = 'source-in'; sg.fillStyle = '#f00'; sg.fillRect(0, 0, w, h);
  const out = mk(w, h), g = out.getContext('2d')!;
  for (const o of discOffsets(OUTLINE.sticker, 20)) g.drawImage(sil, o.x, o.y);
  for (const o of discOffsets(OUTLINE.sticker * 0.5, 12)) g.drawImage(sil, o.x, o.y);
  g.drawImage(sil, 0, 0);
  const a = g.getImageData(0, 0, w, h).data, al = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) al[i] = a[i * 4 + 3];
  g.fillStyle = '#0f0';
  for (const d of strokeDabs(boundaryPoints(al, w, h), seed)) { g.beginPath(); g.ellipse(d.x, d.y, d.r * 1.25, d.r * 0.9, d.x * 0.07, 0, 6.2832); g.fill(); }
  // the ground mark: a short horizontal brush stroke under the feet (never a round disc)
  g.strokeStyle = '#0f0'; g.lineCap = 'round';
  for (const s of groundMark(w / 2, CARD.y + 330 * 1 + 4, 70, seed)) { g.lineWidth = s.w; g.beginPath(); g.moveTo(s.x0, s.y); g.lineTo(s.x1, s.y); g.stroke(); }
  return out;
}
