import type { ChatBand, ChatRingFriend } from '@/lib/core/chat/types';

/**
 * Moon home: where the friends stand around the centre (design/spec/moon-core/MOON-UI.md §2). Pure maths, no DOM.
 * Distance from the centre = how recently the last chat was: near <= 7 d, mid <= 30 d, far = older or never chatted
 * (never-chatted friends come in the far ring ordered by when they became ダチ; the ring data already arrives in that order).
 * About 12 are drawn; more stream in as the player walks (streamStep) and replace only the far ones.
 * Coordinates are fractions of the stage (x of the width, y of the height); h is the figure height as a fraction of the stage height.
 */
export const SHOWN = 12;
export const CAPS: Record<ChatBand, number> = { near: 6, mid: 4, far: 12 };
/** the figures that are always kept in the far ring (so a stream-in always has room) */
export const FAR_MIN = 2;
/** the ring stands on the plaza floor (the lower half of the stage): the farther from the centre, the higher up and smaller (depth) */
export const CENTRE = { x: 0.5, y: 0.7 } as const;
/** the big Bati stands here (fractions); nobody stands inside it */
export const BATI_BOX = { x0: 0.37, x1: 0.63, y0: 0.34, y1: 0.8 } as const;
/** the sofa (lower right of the centre) */
export const SOFA_BOX = { x0: 0.57, x1: 0.78, y0: 0.6, y1: 0.86 } as const;
const RADII: Record<ChatBand, { rx: number; ry: number }> = {
  near: { rx: 0.3, ry: 0.15 },
  mid: { rx: 0.4, ry: 0.2 },
  far: { rx: 0.47, ry: 0.25 },
};
const DEG = Math.PI / 180;
const inBox = (b: { x0: number; x1: number; y0: number; y1: number }, x: number, y: number, m = 0) => x > b.x0 - m && x < b.x1 + m && y > b.y0 - m && y < b.y1 + m;
const PHI = 0.6180339887;

export type Placed = { friend: ChatRingFriend; band: ChatBand; x: number; y: number; h: number; angle: number };
export type Layout = { friends: Placed[]; groups: { x: number; y: number; h: number }[] };

export function bandOf(lastChatAt: string | null, now: number): ChatBand {
  if (!lastChatAt) return 'far';
  const d = (now - Date.parse(lastChatAt)) / 86_400_000;
  return d <= 7 ? 'near' : d <= 30 ? 'mid' : 'far';
}

/** the angles of one band, in the order friends are put in them (spread by the golden ratio so neighbours in time do not stand together); spots that fall on Bati or the sofa are skipped */
export function slotAngles(band: ChatBand, n: number, offset = 0): number[] {
  const cand: number[] = [];
  const total = 24;
  for (let i = 0; i < total; i++) {
    const aa = (((i * 360) / total + offset) % 360 + 360) % 360;
    const p = posOf(band, aa);
    if (!inBox(BATI_BOX, p.x, p.y, 0.02) && !inBox(SOFA_BOX, p.x, p.y, 0.02)) cand.push(aa);
  }
  const picked: number[] = [];
  const step = cand.length / Math.max(1, n);
  for (let i = 0; i < Math.min(n, cand.length); i++) picked.push(cand[Math.floor(i * step)]);
  return picked.sort((a, b) => ((picked.indexOf(a) * PHI) % 1) - ((picked.indexOf(b) * PHI) % 1));
}

export const heightAt = (y: number) => 0.07 + 0.11 * Math.min(1, Math.max(0, (y - 0.45) / 0.5));

export function posOf(band: ChatBand, angle: number) {
  const r = RADII[band];
  const y = CENTRE.y + Math.sin(angle * DEG) * r.ry;
  // lower on the screen = closer to the viewer = bigger (depth)
  const h = heightAt(y);
  return { x: CENTRE.x + Math.cos(angle * DEG) * r.rx, y, h };
}

/**
 * Which friends are drawn: near first (<= 6), then mid (<= 4), the rest far, SHOWN in all. `streamStep` (0, 1, 2 ...) moves the far window along the far list
 * (wrapping), so walking outward brings new faces without ever drawing everybody.
 */
export function pickVisible(friends: ChatRingFriend[], streamStep = 0): { friend: ChatRingFriend; band: ChatBand }[] {
  const by: Record<ChatBand, ChatRingFriend[]> = { near: [], mid: [], far: [] };
  for (const f of friends) by[f.band].push(f);
  const near = by.near.slice(0, CAPS.near);
  // overflow of near / mid falls outward into the far list
  const farAll = [...by.near.slice(CAPS.near), ...by.mid.slice(CAPS.mid), ...by.far];
  const mid = by.mid.slice(0, CAPS.mid);
  const room = Math.max(FAR_MIN, SHOWN - near.length - mid.length);
  const far: ChatRingFriend[] = [];
  if (farAll.length <= room) far.push(...farAll);
  else {
    const start = ((streamStep * Math.ceil(room / 2)) % farAll.length + farAll.length) % farAll.length;
    for (let i = 0; i < room; i++) far.push(farAll[(start + i) % farAll.length]);
  }
  return [
    ...near.map((friend) => ({ friend, band: 'near' as ChatBand })),
    ...mid.map((friend) => ({ friend, band: 'mid' as ChatBand })),
    ...far.map((friend) => ({ friend, band: 'far' as ChatBand })),
  ];
}

export function layoutRing(friends: ChatRingFriend[], o: { streamStep?: number; groups?: number } = {}): Layout {
  const vis = pickVisible(friends, o.streamStep ?? 0);
  const counts: Record<ChatBand, number> = { near: 0, mid: 0, far: 0 };
  for (const v of vis) counts[v.band]++;
  const groups = Math.min(o.groups ?? 0, 2);
  const offsets: Record<ChatBand, number> = { near: 0, mid: 7.5, far: 3.75 };
  const angles = {
    near: slotAngles('near', counts.near, offsets.near),
    mid: slotAngles('mid', counts.mid, offsets.mid),
    far: slotAngles('far', counts.far, offsets.far),
  };
  const used: Record<ChatBand, number> = { near: 0, mid: 0, far: 0 };
  const placed: Placed[] = vis.map(({ friend, band }) => {
    const angle = angles[band][used[band]++ % Math.max(1, angles[band].length)];
    return { friend, band, angle, ...posOf(band, angle) };
  });
  // group clusters stand at the two lower corners of the floor
  const gs = Array.from({ length: groups }, (_, i) => ({ x: i === 0 ? 0.2 : 0.8, y: 0.9, h: heightAt(0.9) }));
  relax(placed, gs);
  for (const p of placed) p.h = heightAt(p.y);
  return { friends: placed, groups: gs };
}

/** the minimum gap between two standing figures (x is scaled by the 1.44 stage aspect) */
export const MIN_GAP = 0.06;
/** nudge figures that stand too close apart (a few passes; deterministic); they never move into Bati or the sofa and stay on the stage */
function relax(a: { x: number; y: number }[], b: { x: number; y: number }[]) {
  const all = [...a, ...b];
  for (let it = 0; it < 40; it++) {
    let moved = false;
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++) {
        const dx = (all[j].x - all[i].x) * 1.44, dy = all[j].y - all[i].y;
        const d = Math.hypot(dx, dy) || 1e-4;
        if (d >= MIN_GAP) continue;
        const k = (MIN_GAP - d) / 2 / d;
        const mx = (dx * k) / 1.44, my = dy * k * 0.6;
        for (const [p, sg] of [[all[i], -1], [all[j], 1]] as const) {
          const nx = Math.min(0.96, Math.max(0.04, p.x + sg * mx));
          const ny = Math.min(0.96, Math.max(0.44, p.y + sg * my));
          if (!insideBati(nx, ny) && !insideSofa(nx, ny)) { p.x = nx; p.y = ny; }
        }
        moved = true;
      }
    if (!moved) break;
  }
}

export const insideBati = (x: number, y: number) => inBox(BATI_BOX, x, y);
export const insideSofa = (x: number, y: number) => inBox(SOFA_BOX, x, y);
