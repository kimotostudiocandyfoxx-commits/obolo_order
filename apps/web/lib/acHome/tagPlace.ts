/**
 * Shared layout round 2 (client 2026-12-14: name tags on the homes sat on balls, on other figures, on each other and
 * under Bati's keys — the old `tagShifts` only moved a tag up). A small 2D label placer for the homes' name tags.
 *
 * Every tag has a few candidate spots around its own figure (its usual spot, above the head, beside the body left or
 * right, under the feet, a step up or down from the usual spot). Tags are placed one after another, nearest figure
 * first; each takes the candidate with the lowest cost:
 *  - overlap with a tag already placed (very high),
 *  - overlap with a no-go box (Bati's corner and keys; very high),
 *  - leaving the screen (high, by how far),
 *  - overlap with another figure's body (by the share of the tag covered),
 *  - a small price per candidate (the usual spot is cheapest) and how far it moves from its figure,
 *  - minus a bonus for the candidate it had last time, so a tag does not hop back and forth (no jitter).
 * Pure: boxes in px, no DOM. AcNameTag runs it a few times a second and moves each tag to its chosen spot every frame.
 */

export type Box = { l: number; t: number; r: number; b: number };

export type TagIn = {
  id: string;
  /** the tag's size (px) */
  w: number;
  h: number;
  /** the figure's drawn box (px) */
  fig: Box;
  /** the usual spot: the tag's centre x and top y (px) */
  at: { x: number; y: number };
  /** nearer figures place first (higher first) */
  rank: number;
};

export type Spot = 'usual' | 'up' | 'down' | 'above' | 'below' | 'left' | 'right';
export const SPOTS: Spot[] = ['usual', 'up', 'down', 'above', 'below', 'right', 'left'];
const SPOT_COST: Record<Spot, number> = { usual: 0, up: 0.12, down: 0.14, above: 0.22, below: 0.24, right: 0.3, left: 0.3 };

/** the kept-from-last-time bonus (a change must win by more than this) */
export const STICK = 0.35;

export type Placed = { id: string; spot: Spot; x: number; y: number; box: Box };

const area = (b: Box) => Math.max(0, b.r - b.l) * Math.max(0, b.b - b.t);
const cut = (a: Box, b: Box): number => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
const shrink = (b: Box, k: number): Box => {
  const dx = ((b.r - b.l) * k) / 2;
  const dy = ((b.b - b.t) * k) / 2;
  return { l: b.l + dx, r: b.r - dx, t: b.t + dy, b: b.b - dy };
};

/** the tag's centre x and top y at a spot */
export function spotAt(t: TagIn, s: Spot): { x: number; y: number } {
  const f = t.fig;
  const fw = f.r - f.l;
  const gap = 3;
  switch (s) {
    case 'usual':
      return t.at;
    case 'up':
      return { x: t.at.x, y: t.at.y - t.h - gap };
    case 'down':
      return { x: t.at.x, y: t.at.y + t.h + gap };
    case 'above':
      return { x: (f.l + f.r) / 2, y: f.t - t.h - gap };
    case 'below':
      return { x: (f.l + f.r) / 2, y: f.b + gap };
    case 'right':
      return { x: f.r - fw * 0.12 + t.w / 2 + gap, y: Math.min(Math.max(t.at.y, f.t), f.b - t.h) };
    case 'left':
      return { x: f.l + fw * 0.12 - t.w / 2 - gap, y: Math.min(Math.max(t.at.y, f.t), f.b - t.h) };
  }
}

/** keep a tag on the screen (6 px air at the sides) */
export function onScreen(x: number, y: number, w: number, h: number, W: number, H: number): { x: number; y: number } {
  return { x: Math.min(Math.max(x, w / 2 + 6), W - w / 2 - 6), y: Math.min(Math.max(y, 4), H - h - 4) };
}

/**
 * Place the tags. `nogo`: boxes no tag may cover (Bati's corner and keys). `prev`: each tag's spot last time.
 * Returns the tags in the input order.
 */
export function placeTags(tags: TagIn[], nogo: Box[], W: number, H: number, prev: Record<string, Spot> = {}): Placed[] {
  const order = tags.map((t, i) => ({ t, i })).sort((a, b) => b.t.rank - a.t.rank || a.i - b.i);
  const placed: Box[] = [];
  const out: Placed[] = new Array(tags.length);
  // the other figures' bodies (their middle: the empty corners of a picture are air)
  const bodies = tags.map((t) => shrink(t.fig, 0.14));
  for (const { t, i } of order) {
    let best: Placed | null = null;
    let bestCost = Infinity;
    for (const s of SPOTS) {
      const raw = spotAt(t, s);
      const p = onScreen(raw.x, raw.y, t.w, t.h, W, H);
      const box: Box = { l: p.x - t.w / 2, r: p.x + t.w / 2, t: p.y, b: p.y + t.h };
      const a = Math.max(1, area(box));
      let cost = SPOT_COST[s];
      // pushed in from off the screen: by how far
      cost += (Math.abs(p.x - raw.x) + Math.abs(p.y - raw.y)) / 40;
      for (const q of placed) cost += (cut(box, q) / a) * 12;
      for (const q of nogo) cost += (cut(box, q) / a) * 20;
      bodies.forEach((q, j) => {
        if (j !== i) cost += (cut(box, q) / a) * 4;
      });
      // drifting away from its own figure reads as someone else's name
      const fx = (t.fig.l + t.fig.r) / 2;
      cost += Math.max(0, Math.abs(p.x - fx) - (t.fig.r - t.fig.l) / 2 - t.w / 2) / 60;
      if (prev[t.id] === s) cost -= STICK;
      if (cost < bestCost) {
        bestCost = cost;
        best = { id: t.id, spot: s, x: p.x, y: p.y, box };
      }
    }
    placed.push(best!.box);
    out[i] = best!;
  }
  return out;
}

/** how much of the tags overlap each other, the no-go boxes or the screen's edge (0: clean) — tests and the lab */
export function tagTrouble(placed: Placed[], nogo: Box[], W: number, H: number): { tags: number; nogo: number; off: number } {
  let tags = 0;
  let ng = 0;
  let off = 0;
  placed.forEach((p, i) => {
    for (let j = i + 1; j < placed.length; j++) if (cut(p.box, placed[j].box) > 4) tags++;
    if (nogo.some((q) => cut(p.box, q) > 4)) ng++;
    if (p.box.l < 0 || p.box.r > W || p.box.t < 0 || p.box.b > H) off++;
  });
  return { tags, nogo: ng, off };
}
