import { clamp } from './layout';

/**
 * Client 2026-12-06 (「どの形のスマホでもいい感じに」): every phone shape, not one breakpoint. The home's buttons and words
 * scale by the screen's short side and its shape (a tall Android, a small iPhone SE, a foldable, an iPad), so a big
 * screen is not an empty one and a small one is not crowded.
 *
 * uiScale: the top bar, ▶, the マイ〇〇 pill, the hints (CSS `--ui`). 1 on a 390×844 phone; an iPad ≈ 1.45.
 */
export function uiScale(W: number, H: number): number {
  if (W > H) return clamp(Math.min(H / 390, W / 844), 0.85, 1.4);
  return clamp(Math.min(W / 390, H / 760), 0.9, 1.6);
}

/** the shapes every home is checked on (layout tests and the screenshots): [name, width, height] in portrait */
export const PHONE_SHAPES: readonly (readonly [name: string, w: number, h: number])[] = [
  ['iPhone SE', 375, 667],
  ['iPhone 15', 393, 852],
  ['iPhone Pro Max', 430, 932],
  ['Android tall', 360, 800],
  ['Android tall L', 412, 915],
  ['Android small', 360, 640],
  ['foldable', 673, 841],
  ['iPad mini', 820, 1180],
  ['iPad Pro', 1024, 1366],
];

/** every shape upright and turned: [name, W, H] */
export const SCREENS: readonly (readonly [name: string, W: number, H: number])[] = PHONE_SHAPES.flatMap(([n, w, h]) => [
  [`${n} portrait`, w, h] as const,
  [`${n} landscape`, h, w] as const,
]);

/** the top bar (icon + name, ▶, the pill) takes this much of the top (px, × uiScale) — no figure's face under it */
export const TOP_BAR_PX = 74;
/** the bottom kept clear for the home indicator (px) */
export const BOTTOM_SAFE_PX = 22;
