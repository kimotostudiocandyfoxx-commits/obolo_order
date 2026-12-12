/**
 * client 2026-12-12 — the group talk by member count, in the AC world (like the homes): the others stand on the plaza's
 * floor in depth tiers (near large, middle smaller, far small) and some float in the open sky above, small; a big group
 * shows only those who talked last (the one speaking always among them, in front) and the rest as a glowing cluster of
 * stars with a "+N" count. Your back stays big in the front (TalkScene's over-the-shoulder framing, not placed here).
 *
 *   3–4 people (1–3 others)  : TalkScene's own conversation row (everyone large, not this module)
 *   5–8   (4–7 others)       : near 2 · middle 3 · sky 2
 *   9–20  (8–19 others)      : near 2 · middle 3 · far 3 · sky 2 — the rest in the stars
 *   21+   (20+ others)       : near 2 · middle 3 · sky 2 — the rest in the stars
 * A wide screen (iPad sideways) gets one more in the middle and far tiers.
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
  /** the depth tier: 0 near, 1 middle, 2 far, 3 sky */
  tier?: number;
};

export type GroupTiers = { near: number; mid: number; far: number; sky: number };

/** how many stand in each tier for `others` others on the stage (you not counted) */
export function groupTiers(others: number, wide = false): GroupTiers {
  const add = wide ? 1 : 0;
  if (others <= 7) {
    const near = Math.min(2, others);
    const mid = Math.min(3, others - near);
    return { near, mid, far: 0, sky: others - near - mid };
  }
  if (others <= 19) return { near: 2, mid: 3 + add, far: 3 + add, sky: 2 };
  return { near: 2, mid: 3 + add, far: 0, sky: 2 };
}

/** how many of the others are on the stage; the rest are stars */
export const groupShown = (others: number, wide = false) => {
  const t = groupTiers(others, wide);
  return Math.min(others, t.near + t.mid + t.far + t.sky);
};

export type GroupGeometry = {
  /** the stage's tall figure height for this screen (px) */
  tall: number;
  /** px above the stage's bottom where feet stand at a depth `dv` behind the front line (0..1 of the place picture's height) */
  feetAt: (dv: number) => number;
  /** the stage's bottom to the screen's top (px): the sky's room */
  skyRoom: number;
  /** the stage's height (px): the tiers step back by shares of it */
  stageH: number;
  narrow: boolean;
  wide: boolean;
};

/** x spreads (0..1 of the width) for a tier of n, kept clear of your back at the lower right */
const spread = (n: number, from: number, to: number) => (n === 1 ? [(from + to) / 2] : Array.from({ length: n }, (_, i) => from + ((to - from) * i) / (n - 1)));

/**
 * The spots of the others, in `order` (who talked last first). `lead` (the one speaking, or who spoke last) always gets
 * the first near place. Those past the tiers come back as `gone` (drawn invisible; they are among the stars).
 */
export function groupSpots(order: string[], lead: string | null, g: GroupGeometry): { spots: Map<string, GroupSpot>; stars: string[] } {
  const ids = lead && order.includes(lead) ? [lead, ...order.filter((x) => x !== lead)] : [...order];
  const t = groupTiers(ids.length, g.wide);
  const spots = new Map<string, GroupSpot>();
  let i = 0;
  const take = (n: number) => ids.slice(i, (i += n));
  const near = take(t.near);
  const mid = take(t.mid);
  const far = take(t.far);
  const sky = take(t.sky);
  const stars = ids.slice(i);
  // your back fills the lower right on a phone: the near tier keeps to the left two thirds
  const right = g.narrow ? 0.62 : 0.7;
  // the depth tiers: each further one stands higher (further back on the plaza) and clearly smaller
  const base = g.feetAt(0.03);
  const big = ids.length >= 8;
  const tierOf = [
    { who: near, bottom: base, k: big ? 0.7 : 0.78, xs: spread(near.length, 0.2, right - 0.04), z: 3 },
    { who: mid, bottom: base + g.stageH * 0.15, k: 0.5, xs: spread(mid.length, 0.12, g.narrow ? 0.82 : 0.86), z: 2 },
    { who: far, bottom: base + g.stageH * 0.27, k: 0.34, xs: spread(far.length, 0.2, 0.8), z: 1 },
  ];
  tierOf.forEach((tr, ti) => {
    // the middle and far tiers sit in the gaps of the tier in front (half a step over)
    const shift = ti === 0 || tr.who.length < 2 ? 0 : ((tr.xs[1] - tr.xs[0]) / 2) * (ti === 1 ? 0.5 : -0.5);
    tr.who.forEach((id, k) =>
      spots.set(id, { x: Math.min(0.92, Math.max(0.08, tr.xs[k] + shift)), bottom: tr.bottom, h: g.tall * tr.k, z: tr.z, w: Math.min(0.42, 0.86 / Math.max(2, tr.who.length)), chest: false, dim: ti > 0, tier: ti }),
    );
  });
  // the sky: small, high and apart, never over your back's corner
  const skyH = g.tall * 0.26;
  const skyBase = base + g.stageH * 0.5;
  const skyTop = Math.max(skyBase, Math.min(skyBase + g.stageH * 0.16, g.skyRoom - skyH - 140));
  const skyXs = spread(sky.length, 0.2, 0.66);
  sky.forEach((id, k) => spots.set(id, { x: skyXs[k], bottom: k % 2 ? skyTop : skyBase, h: skyH, z: 1, w: 0.22, chest: false, dim: true, fly: true, tier: 3 }));
  // the stars: kept (for the animation) but not drawn
  stars.forEach((id) => spots.set(id, { x: 0.5, bottom: skyTop, h: skyH * 0.3, z: 0, w: 0.1, chest: false, dim: true, gone: true, tier: 4 }));
  return { spots, stars };
}
