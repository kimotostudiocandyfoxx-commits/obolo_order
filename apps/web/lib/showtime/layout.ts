/**
 * Where the round picture sits on screen (pure; layout.test.ts). Client 2026-12-18: posts are round and shown as LARGE as possible:
 * the winged frame spans ~96 % of the short screen side (the ring ~76-80 %, its small wings the rest) (phones portrait, tablets, a big landscape screen as room decor),
 * centred a little above the middle on portrait (room below for the name chip and the sofa's arms), centred on landscape.
 */
/** the ring's share of the short side; the small wings at its sides take the rest (ring + wings ~ 98 %) */
export const FILL_PORTRAIT = 0.76;
export const FILL_LANDSCAPE = 0.8;

export function frameRadiusFor(w: number, h: number): { cx: number; cy: number; r: number } {
  const W = Math.max(1, w), H = Math.max(1, h);
  if (W <= H) {
    let r = (FILL_PORTRAIT * W) / 2;
    // never taller than ~62 % of the height (a squarish window)
    r = Math.min(r, H * 0.31);
    return { cx: W / 2, cy: Math.max(r + 12, H * 0.44), r };
  }
  const r = Math.min((FILL_LANDSCAPE * H) / 2, W * 0.31);
  return { cx: W / 2, cy: H * 0.47, r };
}
