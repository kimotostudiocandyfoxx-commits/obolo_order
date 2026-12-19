/**
 * The ONE set of screen classes and layout tokens (owner 2026-12-19: the app must be enjoyable on any screen; the rules live in the foundation so every planet
 * inherits them and the automatic matrix, scripts/screens, can check them). Pure (tested in screenClass.test.ts); the hook is lib/screen/useScreenClass.ts.
 *
 *   phone-s      portrait phone, short side <= 360 (360x640)
 *   phone        portrait phone (390x844)                     <- the reference: every token below is 1 here
 *   phone-land   landscape phone (844x390)
 *   tablet       iPad portrait (820x1180)
 *   tablet-land  iPad landscape (1180x820)
 *   square       aspect 0.8 - 1.25 and short side >= 480 (800x800, 1024x1024, split views)
 *   desktop      wide landscape computer window (1440x900)
 *   tv           very large landscape, width >= 1800 (1920x1080, 3840x2160 css-scaled), viewed from far: lean-back
 * Phone and iPad portrait keep exactly the look they had (uiScale 1 / min(1.5, short / 390): the cap is the owner's single iPad cap).
 */
export type ScreenClass = 'phone-s' | 'phone' | 'phone-land' | 'tablet' | 'tablet-land' | 'square' | 'desktop' | 'tv';
export const SCREEN_CLASSES: ScreenClass[] = ['phone-s', 'phone', 'phone-land', 'tablet', 'tablet-land', 'square', 'desktop', 'tv'];
/** the viewports the automatic matrix opens (one per class, plus the extra sizes of the ones that vary) */
export const SCREEN_SIZES: { id: string; cls: ScreenClass; w: number; h: number }[] = [
  { id: 'phone-s', cls: 'phone-s', w: 360, h: 640 },
  { id: 'phone', cls: 'phone', w: 390, h: 844 },
  { id: 'phone-land', cls: 'phone-land', w: 844, h: 390 },
  { id: 'tablet', cls: 'tablet', w: 820, h: 1180 },
  { id: 'tablet-land', cls: 'tablet-land', w: 1180, h: 820 },
  { id: 'square-800', cls: 'square', w: 800, h: 800 },
  { id: 'square-1024', cls: 'square', w: 1024, h: 1024 },
  { id: 'desktop', cls: 'desktop', w: 1440, h: 900 },
  { id: 'tv-1080', cls: 'tv', w: 1920, h: 1080 },
  { id: 'tv-4k', cls: 'tv', w: 3840, h: 2160 },
];

/** owner ruling 2026-12-19: dpr 1 is the standard in ALL scenes (the ladders only go lower when slow) */
export const STANDARD_DPR = 1;
/** owner ruling 2026-12-19: ONE iPad UI scale cap everywhere */
export const UI_SCALE_MAX = 1.5;

export function classify(w: number, h: number): ScreenClass {
  const short = Math.min(w, h), a = w / Math.max(1, h), land = w > h;
  if (a >= 0.8 && a <= 1.25 && short >= 480) return 'square';
  if (land && w >= 1800) return 'tv';
  if (short < 500) return land ? 'phone-land' : short <= 360 ? 'phone-s' : 'phone';
  if (!land) return 'tablet';
  return w < 1280 ? 'tablet-land' : 'desktop';
}

export type ScreenTokens = {
  cls: ScreenClass;
  w: number;
  h: number;
  aspect: number;
  /** HUD / card / frame scale factor against the 390x844 phone (1 on phones) */
  uiScale: number;
  /** the minimum size of anything tappable, css px (touch 44, pointer 40, TV 72) */
  tapMin: number;
  /** the widest a column of content / a sheet / a card row may be (css px); phones are not limited */
  maxContentW: number;
  /** a large landscape screen watched from a distance: ambient 'lean-back' (Showtime plays on its own, controls hide, bigger type) */
  leanBack: boolean;
  /** thumbs reach the bottom third (touch classes); far-view classes keep controls near the edges instead */
  thumbZone: boolean;
  /** extra side padding so a wide screen keeps the HUD on the content's grid rather than the far window edges (css px per side) */
  gutter: number;
  /** vertical field of view (deg) for a 3D scene whose reference is 38 at the phone aspect: keeps the hero and the key objects framed in square / wide / TV */
  fov: (base?: number) => number;
};

/** the aspect-aware vertical fov: narrower-than-phone keeps the base; square and wide screens get a little more vertical room so the hero + the tree stay framed */
export function fovFor(aspect: number, base = 38): number {
  if (aspect <= 0.75) return base; // phone and iPad portrait and narrower: the reference (their look is unchanged)
  if (aspect >= 1.6) return base + 7; // wide / TV: more of the sky above the tree, the hero not cropped by the HUD
  // 0.75 .. 1.6: linear from the reference
  return base + ((aspect - 0.75) / (1.6 - 0.75)) * 7;
}

export function tokensFor(w: number, h: number): ScreenTokens {
  const cls = classify(w, h), short = Math.min(w, h);
  const tv = cls === 'tv';
  const uiScale = tv ? Math.max(1.8, Math.min(3, (short / 390) * 0.95)) : Math.max(1, Math.min(UI_SCALE_MAX, short / 390));
  return {
    cls, w, h, aspect: w / Math.max(1, h), uiScale,
    tapMin: tv ? 72 : cls === 'desktop' ? 40 : 44,
    maxContentW: cls === 'desktop' ? 1100 : tv ? 1500 : cls === 'tablet-land' ? 1000 : cls === 'square' ? 900 : Infinity,
    leanBack: tv,
    thumbZone: !(cls === 'desktop' || tv),
    gutter: Math.max(0, (w - (cls === 'desktop' ? 1100 : tv ? 1500 : cls === 'tablet-land' ? 1000 : cls === 'square' ? 900 : w)) / 2),
    fov: (base = 38) => fovFor(w / Math.max(1, h), base),
  };
}

/**
 * Framing near a tall My Tree (the growth stages, components/meadow/myTreeGrowth.ts): the camera pulls back a little and looks a touch
 * higher while the player is near a tree taller than the old one (9 world units), so the door and the lower crown stay in view; the top
 * of a giant tree may still leave the screen (that is the giant feel). treeH = the tree's world height, dist = the player's distance to
 * it, aspect = w / h. distK multiplies the camera distance, lift raises the look point (world units: the view tilts up a little).
 */
export function tallTreeFraming(treeH: number, dist: number, aspect: number): { distK: number; lift: number } {
  const tall = Math.max(0, Math.min(1.4, (treeH - 9) / 9));
  const t = Math.max(0, Math.min(1, (dist - 16) / (52 - 16)));
  const near = 1 - t * t * (3 - 2 * t);
  const k = tall * near;
  return { distK: 1 + 0.2 * k * (aspect <= 0.75 ? 1 : 0.7), lift: 4 * k * (aspect <= 0.75 ? 1 : 0.75) };
}
