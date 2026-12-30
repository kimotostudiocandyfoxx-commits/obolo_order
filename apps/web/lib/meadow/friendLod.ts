/**
 * FRIEND LOD (design/spec/moon-core/PERF-LOD-POLICY.md): who is a live 3D rider, who is a baked card, who is not drawn, decided by one pure function so it can be tested and shared.
 *  tiers   : live (full 3D, <= caps.live) > card (baked billboard, <= caps.cards) > culled (not drawn; the plaza's soft appear brings it back from the floor)
 *  priority: the tapped / previewed friend first, then a fresh-work friend (born < 1), then by distance; the hero is never a friend and is always full quality
 *  hysteresis: a friend enters a tier inside `in` and only leaves it beyond `out` (> in), and a live friend keeps its slot while it is inside the live `out` radius and still within the cap, so a friend
 *              walking along a boundary never flickers between tiers
 * Pure: no three.js. `prev` is the previous result (ids per tier).
 */
import { PLAZA_FRIEND_R } from '@/lib/planet/planets';
export type LodFriend = { id: number; x: number; z: number; taken?: boolean; /** 0..1 appear progress (< 1 = fresh) */ born?: number };
export type LodRadii = { liveIn: number; liveOut: number; cardIn: number; cardOut: number };
export const LOD_RADII: LodRadii = { liveIn: 9, liveOut: 11.5, cardIn: PLAZA_FRIEND_R, cardOut: PLAZA_FRIEND_R + 3 };
export type LodResult = { live: number[]; cards: number[] };
export type LodOpts = { liveCap: number; cardCap: number; radii?: LodRadii; /** the tapped / previewed friend id (always first) */ pinned?: number | null };

export function pickLod(friends: readonly LodFriend[], hero: { x: number; z: number }, o: LodOpts, prev: LodResult = { live: [], cards: [] }): LodResult {
  const r = o.radii ?? LOD_RADII;
  const wasLive = new Set(prev.live), wasCard = new Set(prev.cards);
  type Row = { f: LodFriend; d: number; score: number };
  const rows: Row[] = [];
  for (const f of friends) {
    if (f.taken) continue;
    const d = Math.hypot(f.x - hero.x, f.z - hero.z);
    // a friend already live / card stays in until it passes the OUT radius; a new one needs the IN radius
    const cardOk = d <= (wasLive.has(f.id) || wasCard.has(f.id) ? r.cardOut : r.cardIn);
    if (!cardOk && f.id !== o.pinned) continue;
    // lower = more important: pinned, then fresh work, then nearest; a previously live friend gets a small head start (no swapping two almost equally near friends back and forth)
    const score = (f.id === o.pinned ? -1e6 : 0) + ((f.born ?? 1) < 1 ? -1000 : 0) + d - (wasLive.has(f.id) ? 2.5 : 0);
    rows.push({ f, d, score });
  }
  rows.sort((a, b) => a.score - b.score || a.f.id - b.f.id);
  const live: number[] = [], cards: number[] = [];
  for (const { f, d } of rows) {
    const liveOk = live.length < o.liveCap && (f.id === o.pinned || d <= (wasLive.has(f.id) ? r.liveOut : r.liveIn));
    if (liveOk) live.push(f.id);
    else if (cards.length < o.cardCap) cards.push(f.id);
  }
  return { live, cards };
}
