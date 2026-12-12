/**
 * client 2026-12-12 — the group talk in the AC world. The one speaking is BIG and in the CENTRE on the plaza's floor;
 * figures of a similar size never stand overlapping. Everyone else is clearly smaller: two at the floor's sides (rule B)
 * or none (rule A), and the rest float in the open sky at different depths (the higher, the further and smaller), each
 * at its own place so no two of a size overlap. A big group's rest is a constellation of stars with a "+N" count.
 * Your back stays in the front (TalkScene's over-the-shoulder framing, not placed here).
 *
 *   rule B (the default): floor = the speaker (centre, big) + two others at the left and right sides (small, a step
 *            back); the rest fly. A 3-person group (two others): the speaker in the centre, the other at a side.
 *   rule A: only the speaker stands on the floor; everyone else flies.
 * The sky holds up to 9 (a wide screen 11); past that, stars with +N.
 * When the speaker changes, the spots change and the stage glides them there (the new speaker comes down to the centre,
 * the last one goes to a side or up into the sky).
 *
 * Pure: the stage (components/talk/TalkScene.tsx) gives the order (who talked last first), the one speaking and its
 * geometry, and applies the spots.
 */
import type { StageSpot } from './speakerZoom';

export type GroupSpot = StageSpot & {
  /** floats in the sky (slow drift) */
  fly?: boolean;
  /** not on the stage now (one of the stars): kept for the exit / entry animation, drawn invisible */
  gone?: boolean;
  /** 0 the speaker, 1 a floor side, 3 the sky, 4 the stars */
  tier?: number;
};

export type GroupRule = 'a' | 'b';

/** how many fly at most (the rest are stars) */
export const GROUP_SKY_MAX = { phone: 9, wide: 10 } as const;

/** how many of the others are on the stage (floor + sky); the rest are stars */
export function groupShown(others: number, wide = false, rule: GroupRule = 'b'): number {
  const floor = rule === 'a' ? 1 : 3;
  return Math.min(others, floor + (wide ? GROUP_SKY_MAX.wide : GROUP_SKY_MAX.phone));
}

export type GroupGeometry = {
  /** the stage's tall figure height for this screen (px) */
  tall: number;
  /** px above the stage's bottom where feet stand at a depth `dv` behind the front line (0..1 of the place picture's height) */
  feetAt: (dv: number) => number;
  /** the stage's bottom to the screen's top (px): the sky's room */
  skyRoom: number;
  /** the stage's height (px) */
  stageH: number;
  narrow: boolean;
  wide: boolean;
};

/** sizes (× the tall height): the speaker big, the floor's sides clearly smaller, the sky smaller still by depth */
export const GROUP_SCALE = { speaker: 0.92, side: 0.4, skyNear: 0.24, skyFar: 0.1 } as const;

/** the speaker never taller than this share of the screen's height (the bubbles keep their room) */
export const GROUP_SPEAKER_MAX = { phone: 0.6, wide: 0.64 } as const;

/**
 * The sky's places, in the order they are filled: x (0..1 of the width) and v (0 low and near … 1 high and far). Spread
 * apart so no two overlap; the size follows v, so neighbours differ in size.
 */
const SKY: { x: number; v: number }[] = [
  { x: 0.8, v: 0.12 },
  { x: 0.16, v: 0.2 },
  { x: 0.58, v: 0.42 },
  { x: 0.12, v: 0.58 },
  { x: 0.86, v: 0.52 },
  { x: 0.36, v: 0.7 },
  { x: 0.7, v: 0.82 },
  { x: 0.2, v: 0.92 },
  { x: 0.9, v: 0.9 },
  { x: 0.48, v: 0.97 },
  { x: 0.34, v: 0.32 },
];

/** the sky place kept for a big group's constellation of stars (high, in the middle) */
const STAR_SLOT = 9;

/**
 * The spots of the others, in `order` (who talked last first). `lead` (the one speaking, or who spoke last) always
 * stands in the centre of the floor. Those past the sky come back as `gone` (drawn invisible; they are among the stars).
 */
export function groupSpots(order: string[], lead: string | null, g: GroupGeometry, rule: GroupRule = 'b'): { spots: Map<string, GroupSpot>; stars: string[]; starsAt: { x: number; bottom: number } } {
  const ids = lead && order.includes(lead) ? [lead, ...order.filter((x) => x !== lead)] : [...order];
  const spots = new Map<string, GroupSpot>();
  const base = g.feetAt(0.03);
  const [speaker, ...rest] = ids;
  // your back fills the lower right on a phone: the centre sits a little left of the middle
  const centre = g.narrow ? 0.42 : 0.46;
  if (speaker) spots.set(speaker, { x: centre, bottom: base, h: g.tall * GROUP_SCALE.speaker, z: 4, w: 0.5, chest: false, dim: false, tier: 0 });
  const sides = rule === 'b' ? rest.slice(0, 2) : [];
  const sideX = g.narrow ? [0.1, 0.8] : [0.12, 0.84];
  sides.forEach((id, k) =>
    spots.set(id, { x: sideX[k], bottom: base + g.stageH * 0.2, h: g.tall * GROUP_SCALE.side, z: 2, w: 0.26, chest: false, dim: true, tier: 1 }),
  );
  const flyers = rest.slice(sides.length);
  const skyMax = Math.min(SKY.length - 1, g.wide ? GROUP_SKY_MAX.wide : GROUP_SKY_MAX.phone);
  const sky = flyers.slice(0, skyMax);
  const stars = flyers.slice(skyMax);
  // with stars, the highest middle place (STAR_SLOT) is kept for their constellation
  const slots = stars.length ? SKY.filter((_, k) => k !== STAR_SLOT) : SKY;
  // the sky: from just over the floor's back up to under the top bar's room
  const lowBand = base + g.stageH * 0.42;
  const highBand = Math.max(lowBand, g.skyRoom - g.tall * GROUP_SCALE.skyFar - 70);
  sky.forEach((id, k) => {
    const { x, v } = slots[k];
    const kH = GROUP_SCALE.skyNear + (GROUP_SCALE.skyFar - GROUP_SCALE.skyNear) * v;
    spots.set(id, { x, bottom: lowBand + (highBand - lowBand) * v, h: g.tall * kH, z: 1, w: 0.18, chest: false, dim: true, fly: true, tier: 3 });
  });
  // the stars: kept (for the animation) but not drawn; their constellation sits at the kept place
  const at = { x: SKY[STAR_SLOT].x, bottom: lowBand + (highBand - lowBand) * SKY[STAR_SLOT].v };
  stars.forEach((id) => spots.set(id, { x: at.x, bottom: at.bottom, h: g.tall * 0.05, z: 0, w: 0.1, chest: false, dim: true, gone: true, tier: 4 }));
  return { spots, stars, starsAt: at };
}
