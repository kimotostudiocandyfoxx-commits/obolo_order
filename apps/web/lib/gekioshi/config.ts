/**
 * 激推しモード (super-collect mode) CONFIG (design/spec/gekioshi.md). Lab prototype: `?gekioshi=1` turns it on (default OFF for everybody).
 * Pure data, no DOM. The look block rides in PlanetConfig.gekioshi so another planet (Mercury's jelly kit) can follow with its own numbers.
 * TODO (owner's game design, NOT decided here): how / when the mode unlocks, cooldown, rewards, any ranking.
 */
export type GekiLook = {
  /** the body's stretch along its length (the hero's local z) and the wings' extra width (x) */
  stretch: number;
  wing: number;
  /** tail puffs behind the body (one instanced draw), their size in world units and the spacing in seconds of trail */
  tailPuffs: number;
  puffSize: number;
  /** tiny horn nubs (two more instances of the same puff mesh: no extra draw) */
  horns: boolean;
  /** the body hue cycle (Hz, always <= 3) and the soft pastel saturation / lightness of the tint */
  hueHz: number;
  tint: { s: number; l: number; mix: number };
};

export type GekiConfig = {
  /** hold on the hero this long (ms) to transform; releasing earlier cancels */
  holdMs: number;
  /** the strain (ふんばり) starts after this much of the hold (ms) */
  strainMs: number;
  /** the mode ends at this many seconds / works, whichever comes first */
  maxSec: number;
  maxWorks: number;
  /** movement speed multiplier while transformed */
  speedK: number;
  /** friends within this distance of the hero are pulled in (world units); touch = collected at once */
  magnetR: number;
  touchR: number;
  /** a pulled friend takes this long (s) to fly into the hero */
  pullSec: number;
  /** a collect within this many seconds of the last continues the combo (the pitch ladder climbs) */
  comboSec: number;
  /** the transform animation (s), the un-transform puff (s) */
  morphSec: number;
  endSec: number;
  look: GekiLook;
};

/** Jupiter's dragon-butterfly (the template look; Mercury's jelly kit adds its own block later) */
export const JUPITER_GEKI_LOOK: GekiLook = { stretch: 1.45, wing: 1.3, tailPuffs: 5, puffSize: 0.6, horns: true, hueHz: 0.35, tint: { s: 0.85, l: 0.7, mix: 0.85 } };

export const GEKI_DEFAULT: Omit<GekiConfig, 'look'> = {
  holdMs: 3000, strainMs: 500, maxSec: 25, maxWorks: 30, speedK: 1.15, magnetR: 6, touchR: 1.9, pullSec: 0.32, comboSec: 1.4, morphSec: 0.75, endSec: 1.0,
};

const num = (q: URLSearchParams, k: string): number | null => {
  const v = q.get(k);
  const n = v == null || v === '' ? NaN : Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** `?gekioshi=1` (the lab flag; anything else = off) */
export const gekiFlag = (search: string): boolean => new URLSearchParams(search).get('gekioshi') === '1';

/** the planet's block + the URL overrides `?gekiTime=` (s) `?gekiMax=` (works) `?gekiHold=` (ms, lab checks) */
export function gekiConfigOf(look: GekiLook | undefined, search = ''): GekiConfig {
  const q = new URLSearchParams(search);
  const l = { ...(look ?? JUPITER_GEKI_LOOK) };
  l.hueHz = Math.min(3, Math.max(0, l.hueHz)); // never faster than 3 Hz (no strobing)
  return {
    ...GEKI_DEFAULT,
    maxSec: Math.min(120, num(q, 'gekiTime') ?? GEKI_DEFAULT.maxSec),
    maxWorks: Math.min(200, Math.round(num(q, 'gekiMax') ?? GEKI_DEFAULT.maxWorks)),
    holdMs: Math.max(300, num(q, 'gekiHold') ?? GEKI_DEFAULT.holdMs),
    look: l,
  };
}
