import { clamp } from './layout';

/**
 * Client 2026-12-06 (「どの形のスマホでもいい感じに」): every phone shape, not one breakpoint. The home's buttons and words
 * scale by the screen's short side and its shape (a tall Android, a small iPhone SE, a foldable, an iPad), so a big
 * screen is not an empty one and a small one is not crowded.
 *
 * uiScale: the top bar, ▶, the マイ〇〇 pill, the hints (CSS `--ui`). 1 on a 390×844 phone; an iPad ≈ 1.45.
 */
export function uiScale(W: number, H: number): number {
  // a computer screen (700 px tall or more) lets the bar grow a little more (1.8)
  if (W > H) return clamp(Math.min(H / 390, W / 844), 0.85, H >= 700 ? 1.8 : 1.4);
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

/**
 * Client 2026-12-06 (パソコンの横長・正方形も): computer screens and windows, and an iPad in split view — checked as they
 * are (not turned). [name, W, H]
 */
export const DESKTOP_SCREENS: readonly (readonly [name: string, W: number, H: number])[] = [
  ['laptop 720p', 1280, 720],
  ['laptop 1440×900', 1440, 900],
  ['desktop 1080p', 1920, 1080],
  ['desktop 1440p', 2560, 1440],
  ['ultrawide', 3440, 1440],
  ['square window', 1000, 1000],
  ['tall window', 900, 1100],
  ['wide window', 1100, 900],
  ['iPad split view', 678, 1024],
];

/** every phone shape (both ways) and every computer screen */
export const ALL_SCREENS: readonly (readonly [name: string, W: number, H: number])[] = [...SCREENS, ...DESKTOP_SCREENS];

/**
 * the stage a planet lays itself out in: the whole screen, except a very wide one — a computer screen (600 px tall or
 * more) wider than 16:9, or any screen wider than a turned phone (2.3:1) — gets a centred stage of that width, its
 * sides the planet's picture, blurred (client 2026-12-06: ultrawide → a 16:9 stage in the middle)
 */
export function stageSize(W: number, H: number): { W: number; H: number; x: number } {
  const max = H >= 600 ? 16 / 9 : 2.3;
  if (W / H <= max + 0.001) return { W, H, x: 0 };
  const w = Math.round(H * max);
  return { W: w, H, x: Math.round((W - w) / 2) };
}

/** the top bar (icon + name, ▶, the pill) takes this much of the top (px, × uiScale) — no figure's face under it */
export const TOP_BAR_PX = 74;
/** the bottom kept clear for the home indicator (px) */
export const BOTTOM_SAFE_PX = 22;

/**
 * client 2026-12-07 (the {bati} button, fix): the button's corner (BatiButton.module.css .root: 12 px from the right,
 * 14 px from the bottom; the keyboard 44 + gap 8 + {bati} 74 wide, 84 tall). Every home keeps its figures and names
 * out of it: a row whose figure or name would reach the corner is lifted (rows.ts, marsSky.ts, mercury.ts).
 */
export const BATI_BTN = { right: 12, bottom: 14, w: 126, h: 84 } as const;
/** the air kept round the button (px) */
export const BATI_PAD = 8;
/**
 * a short sideways phone (under 440 px tall: every phone turned) has no room for the full button in its corner: a slim
 * one at the right edge (BatiButton.module.css, the same media query) — {bati} 44 wide and 52 tall over the keyboard
 * (34), one above the other
 */
export const BATI_SHORT_H = 440;
export const BATI_BTN_SHORT = { w: 44, h: 92 } as const;
export const batiShort = (W: number, H: number) => W > H && H < BATI_SHORT_H;
/** audit 3: the button is drawn bigger on a computer / a big tablet (BatiButton.module.css, the same media queries) */
export const batiScale = (W: number, H: number): number => (batiShort(W, H) ? 1 : W >= 1000 && H >= 1000 ? 1.4 : W >= 900 && H >= 700 ? 1.25 : 1);
export const batiBox = (W: number, H: number) => {
  const d = batiShort(W, H) ? BATI_BTN_SHORT : BATI_BTN;
  const k = batiScale(W, H);
  return { l: W - BATI_BTN.right - d.w * k, r: W - BATI_BTN.right, t: H - BATI_BTN.bottom - d.h * k, b: H - BATI_BTN.bottom };
};
/** how far up (px) a thing spanning [l, r] whose lowest point is `bottom` must move to clear the button (0: it is clear) */
export function liftForBati(l: number, r: number, bottom: number, W: number, H: number): number {
  const B = batiBox(W, H);
  if (r <= B.l - BATI_PAD || l >= B.r + BATI_PAD) return 0;
  return Math.max(0, bottom - (B.t - BATI_PAD));
}
