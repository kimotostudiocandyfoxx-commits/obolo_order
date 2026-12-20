import { blit, CELLS, drawGlyphs, getAtlas, type Ink } from './markAtlas';
import { countGlyphs, phaseLayout, variantInfo, type UnreadVariant } from './unreadMark';

/** one painted piece of a mark (variant 4 has several that bob on their own; the rest have one): its box in CSS px inside the mark and how to paint it from the atlas */
export type Part = { x: number; y: number; w: number; h: number; paint: (g: CanvasRenderingContext2D, atlas: HTMLCanvasElement) => void; bob: { delay: number; amp: number } };
export type Layout = { w: number; h: number; parts: Part[] };

const DAB = 26, GAP = 3;

/** the pieces of a mark for a count, in CSS px at scale 1 */
export function layoutFor(variant: UnreadVariant, n: number): Layout {
  const v = variantInfo(variant);
  const gl = countGlyphs(n);
  const two = gl.length > 1;
  const one = (cellKey: 'crescent' | 'seal' | 'letter' | 'cloud' | 'ribbon', cx: number, cy: number, gh: number, ink: Ink): Layout => ({
    w: v.w, h: v.h,
    parts: [{ x: 0, y: 0, w: v.w, h: v.h, bob: { delay: 0, amp: 1 }, paint: (g, a) => { blit(g, a, CELLS[cellKey], 0, 0, v.w, v.h); drawGlyphs(g, a, gl, cx * v.w, cy * v.h, gh * v.h * (two ? 0.82 : 1), ink); } }],
  });
  switch (variant) {
    case 1: return one('crescent', 0.66, 0.37, 0.34, 'rim');
    case 2: return one('seal', 0.5, 0.485, 0.31, 'ink');
    case 3: return one('letter', 0.72, 0.73, 0.27, 'ink');
    case 5: return one('cloud', 0.52, 0.47, 0.4, 'ink');
    case 6: return one('ribbon', 0.48, 0.49, 0.36, 'ink');
    default: {
      const { dabs, plus } = phaseLayout(n);
      const parts: Part[] = [];
      let x = 0;
      for (let i = 0; i < dabs; i++) {
        const rc = CELLS.phase[i];
        parts.push({ x, y: i % 2 ? 3 : 0, w: DAB, h: DAB, bob: { delay: i * 0.45, amp: i % 2 ? 0.8 : 1 }, paint: (g, a) => blit(g, a, rc, 0, 0, DAB, DAB) });
        x += DAB + GAP;
      }
      if (plus.length) {
        const gh = 22, w = plus.reduce((s, c) => s + (c === '+' ? 24 : 26), 0) * (gh / 46);
        parts.push({ x: x + 3, y: 2, w, h: DAB, bob: { delay: 0.9, amp: 0.6 }, paint: (g, a) => drawGlyphs(g, a, plus, w / 2, DAB / 2, gh, 'rim') });
        x += 3 + w;
      }
      return { w: Math.max(DAB, x - (plus.length ? 0 : GAP)), h: v.h, parts };
    }
  }
}

/** paint a part into a canvas (its CSS size times dpr) */
export function paintPart(cv: HTMLCanvasElement, part: Part, scale: number, dpr: number) {
  const atlas = getAtlas();
  const g = cv.getContext('2d');
  if (!atlas || !g) return;
  cv.width = Math.max(1, Math.round(part.w * scale * dpr));
  cv.height = Math.max(1, Math.round(part.h * scale * dpr));
  g.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
  g.imageSmoothingQuality = 'high';
  part.paint(g, atlas);
}

/** the brief shimmer when a NEW message arrives: five tiny white brush dabs around the mark (positions seeded by the arrival number) */
export function paintSpark(cv: HTMLCanvasElement, w: number, h: number, pad: number, seed: number, dpr: number) {
  const atlas = getAtlas();
  const g = cv.getContext('2d');
  if (!atlas || !g) return;
  cv.width = Math.round((w + pad * 2) * dpr); cv.height = Math.round((h + pad * 2) * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  let s = (seed * 9301 + 49297) % 233280;
  const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.28 + r() * 0.8, k = 0.62 + r() * 0.2, size = 11 + r() * 8;
    const x = pad + w / 2 + Math.cos(a) * (w / 2 + pad * 0.1) * k * 1.15 - size / 2, y = pad + h / 2 + Math.sin(a) * (h / 2 + pad * 0.2) * k * 1.2 - size / 2;
    blit(g, atlas, CELLS.spark[i % 4], x, y, size, size);
  }
}
