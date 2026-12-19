/**
 * Where the big tap card goes (pure; tested in cardPlace.test.ts): as large as fits (up to ~80 % of the width), upper-centre first, and it must
 * not cover the hero, a nearby friend, the HUD or the thumb zone. Candidate sizes run from large to small; for each, candidate spots run
 * from upper-centre outward (left / right / further down); the first collision-free spot of the biggest size that has one wins. If nothing is free at the
 * smallest size, the spot with the least overlap is used (flagged).
 * The card's extent: the ring box (d + 2 pad) plus the title strip hanging off its lower edge and the name chip over its top.
 */
import { tokensFor } from '@/lib/screen/screenClass';
export type Box = { x: number; y: number; w: number; h: number };
export type Placed = { cx: number; cy: number; d: number; collided: boolean };

const PAD = 0.09;
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** the title strip + name chip hanging off the ring */
export function titleBoxes(cx: number, cy: number, d: number): Box[] {
  return [{ x: cx - 120, y: cy + d / 2 - 36, w: 240, h: 76 }, { x: cx - 50, y: cy - d / 2 - 22, w: 100, h: 30 }];
}
/** the ring is a circle: how far it reaches into a box (0 = clear) */
function ringOver(cx: number, cy: number, r: number, o: Box): number {
  const nx = Math.max(o.x, Math.min(cx, o.x + o.w)), ny = Math.max(o.y, Math.min(cy, o.y + o.h));
  const dist = Math.hypot(cx - nx, cy - ny);
  return dist < r ? (r - dist + 1) * 40 : 0;
}
/** how many of these boxes the card touches (ring circle or title strip / chip) */
function countHit(cx: number, cy: number, d: number, boxes: Box[], frame = false): number {
  const r = frame ? d / 2 + d * 0.03 : d / 2 + d * PAD;
  return boxes.filter((o) => ringOver(cx, cy, r, o) > 0 || (frame ? frameParts(cx, cy, d) : titleBoxes(cx, cy, d)).some((b) => overlap(b, o) > 0)).length;
}
/** everything the card occupies, summed overlap against the keep-out boxes */
function overOf(cx: number, cy: number, d: number, keep: Box[], frame = false): number {
  const r = frame ? d / 2 + d * 0.03 : d / 2 + d * PAD;
  return keep.reduce((t, o) => t + ringOver(cx, cy, r, o) + (frame ? frameParts(cx, cy, d) : titleBoxes(cx, cy, d)).reduce((u, b) => u + overlap(b, o), 0), 0);
}
/** the winged frame's extras round the ring: the name plate under it and the two wings at its sides (ring diameter d) */
export function frameParts(cx: number, cy: number, d: number): Box[] {
  return [
    { x: cx - 0.35 * d, y: cy + 0.4 * d, w: 0.7 * d, h: 0.2 * d },
    { x: cx - 0.9 * d, y: cy - 0.4 * d, w: 0.44 * d, h: 0.5 * d },
    { x: cx + 0.46 * d, y: cy - 0.4 * d, w: 0.44 * d, h: 0.5 * d },
  ];
}

export function hudBoxes(screen: { w: number; h: number }): Box[] {
  return [
    { x: 0, y: 0, w: screen.w, h: 66 },
    // (the small round tokens under the map are prototype stubs: a card may pass over them rather than shrink)
  ];
}

/**
 * `hard` boxes (the hero) must stay clear; `soft` boxes (the friends) are avoided with a price: covering a friend costs as much as shrinking the card by
 * ~75 px, so the card shrinks or moves rather than cover one, but when the screen is crowded it still takes the largest spot that fits best.
 */
export function placeCard(screen: { w: number; h: number }, hard: Box[], soft: Box[] = [], opts: { sizes?: number[]; frame?: boolean } = {}): Placed {
  const sizes = (opts.sizes ?? (opts.frame ? [0.56, 0.52, 0.48, 0.44, 0.4, 0.35] : [0.8, 0.72, 0.64, 0.56, 0.48, 0.4])).map((k) => Math.round(Math.min(screen.w * k, opts.frame ? 250 : 340)));
  const keepHard = [...hudBoxes(screen), ...hard];
  const top = 66;
  type Cand = { cx: number; cy: number; d: number; hard: number; soft: number; cost: number };
  let best = null as Cand | null;
  for (const d of sizes) {
    const r = opts.frame ? d / 2 + d * 0.03 : d / 2 + d * PAD;
    const half = opts.frame ? d * 0.9 : r;
    const minCy = top + r + 6;
    const xs = [0, -0.12, 0.12, -0.24, 0.24, -0.36, 0.36].map((k) => Math.round(screen.w / 2 + k * screen.w));
    for (const cx of xs) {
      if (cx - half < 4 || cx + half > screen.w - 4) continue;
      for (let cy = minCy; cy < screen.h * 0.8; cy += 10) {
        const h = overOf(cx, cy, d, keepHard, opts.frame);
        const sft = countHit(cx, cy, d, soft, opts.frame);
        // upper-centre first: a small cost for going sideways or down; bigger is better
        const cost = h * 1e4 + sft * (opts.frame ? 200 : 450) + Math.abs(cx - screen.w / 2) * 0.6 + (cy - minCy) * 0.5 - d * (opts.frame ? 9 : 6);
        if (!best || cost < best.cost) best = { cx, cy, d, hard: h, soft: sft, cost };
      }
    }
  }
  const b = best ?? { cx: Math.round(screen.w / 2), cy: Math.round(screen.h * 0.4), d: sizes[sizes.length - 1], hard: 1, soft: 0 };
  return { cx: b.cx, cy: b.cy, d: b.d, collided: b.hard > 0 || b.soft > 0 };
}

/**
 * The winged card's FIXED place (client 2026-12-18: the card showed up in different places between taps). Before, placeCard() searched for a spot that
 * dodged the hero and the friends nearest to the tapped one, so the answer moved with the friends' positions; now the place depends only on the screen:
 * horizontally centred, one comfortable size, and a fixed height in the band between the HUD and the hero (upper thumb-safe area; the bottom third stays free
 * for the thumb). Friends behind it are simply covered (the card is the moment's focus); the hero stays clear because the card ends above the hero's head.
 * Landscape: the ring is limited by the height. Pure; tested.
 */
/** the UI scale for big screens (iPad): 1 on a phone (short side 390), growing with the short side, capped at 1.5 (lib/screen) */
export const uiScaleOf = (screen: { w: number; h: number }) => tokensFor(screen.w, screen.h).uiScale; // (the shared screen classes: lib/screen)

export function placeCardFixed(screen: { w: number; h: number }): Placed {
  const d = Math.round(Math.min(screen.w * 0.56, 250 * uiScaleOf(screen), screen.h * 0.36));
  const top = 66 * uiScaleOf(screen) + 8;
  // the ring's centre: 36 % of the height, but never so high that the ring's top (and the name chip) touches the HUD band
  const cy = Math.round(Math.max(top + d * 0.55, screen.h * 0.36));
  return { cx: Math.round(screen.w / 2), cy, d, collided: false };
}
