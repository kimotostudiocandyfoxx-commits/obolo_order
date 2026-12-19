/**
 * An island scene (sky exploration phase 1) on the home meadow's template (lib/meadow/world.ts): the same round plaza, path and gate, but
 * the island's big category tree stands in the middle (where My Tree is at home) and its 8 sub-concept trees stand on the ring, each with
 * its posts gathered round it as butterflies. Pure (island.test.ts): builds a MeadowState the meadow renderer draws as it is.
 */
import { CATEGORY_BY_ID } from '../trip3d/categoryTrees';
import { HOVER_Y, RING, edgeAt, islandD, CZ, rng, startMeadow, type Friend, type MeadowState, type TreeSpot } from '../meadow/world';
import type { Island, SubTree } from './islands';
import { CENTRE, assignPosts, freshOnly, type Post } from './posts';
import { planetFeeds, toSkyPost } from '../planet/feeds';
import { currentPlanet } from '../planet/current';
import { treeTarget } from './crowd';

/** the island scene's trees: the big centre tree (uid 0) then the 8 subs in ring order (uid 1..8) */
export function islandTrees(island: Island, counts: Map<string, number>): TreeSpot[] {
  const cat = CATEGORY_BY_ID.get(island.id) ?? -1;
  const out: TreeSpot[] = [{ x: 0, z: 0, h: 10, kind: 'home', cat, uid: 0, word: island.word, crown: island.crown }];
  island.subs.forEach((s, i) => {
    const a = ((RING.a0Deg + i * 45) * Math.PI) / 180;
    const sleep = (counts.get(s.id) ?? 0) === 0;
    out.push({ x: Math.cos(a) * RING.r, z: Math.sin(a) * RING.r, h: 5.6, kind: 'ring', cat, uid: i + 1, word: s.word, crown: sleep ? sleepy(s.crown) : s.crown, sleep });
  });
  return out;
}
/** a sleeping tree's crown: its colour, paler and greyed toward a soft lavender */
export function sleepy(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const to = [0xc9, 0xc6, 0xd8];
  return '#' + c.map((v, i) => Math.round(v * 0.45 + to[i] * 0.55).toString(16).padStart(2, '0')).join('');
}

export type IslandScene = {
  island: Island;
  st: MeadowState;
  /** the post each butterfly carries (by friend id) */
  posts: Map<number, Post>;
  /** every tree's posts (by sub id, CENTRE for the big tree) */
  byTree: Map<string, Post[]>;
  /** tree uid -> sub (null = the centre tree) */
  subOf: (uid: number) => SubTree | null;
  /** figures per tree (lib/sky/crowd.ts: 4 with headroom, 3 on a heavy planet) */
  target: number;
  /** every picture the island's figures can carry (shown + waiting): the idle frames' atlas */
  srcs: string[];
};

export function buildIslandScene(island: Island, opts: { posts?: Post[]; selfMini?: number; now?: number; target?: number } = {}): IslandScene {
  // only posts within 88 h fly outside (the feed may hold older ones: they are left to the galleries)
  const posts = freshOnly(opts.posts ?? planetFeeds().islandPosts(island, opts.now).map(toSkyPost), opts.now ?? Date.now());
  const byTree = assignPosts(posts, island);
  const counts = new Map([...byTree].map(([k, v]) => [k, v.length] as const));
  const st = startMeadow([], opts.selfMini ?? 2);
  st.trees = islandTrees(island, counts);
  st.friends = [];
  st.seq = 0;
  const map = new Map<number, Post>();
  const r = rng(island.id.length * 97 + 13);
  const selfMini = opts.selfMini ?? 2;
  // each tree shows `target` figures (its newest posts); the rest wait in line and step in, one for each figure collected (the same
  // post-backed figure, so its frame, card and Showtime agree); a tree whose line is empty thins out, and sleeps once it has none
  const target = opts.target ?? treeTarget(currentPlanet());
  const waiting = new Map<number, Post[]>();
  for (const t of st.trees) {
    const key = t.uid === 0 ? CENTRE : island.subs[t.uid - 1].id;
    const list = byTree.get(key) ?? [];
    for (const p of list.slice(0, target)) map.set(placeFriend(st, t, r, p.who, selfMini).id, p);
    waiting.set(t.uid, list.slice(target));
  }
  st.spawn = (host) => {
    const p = waiting.get(host)?.shift();
    const t = st.trees.find((x) => x.uid === host);
    if (!p || !t) return null;
    const f = placeFriend(st, t, rng(st.seq * 31 + 5), p.who, selfMini);
    map.set(f.id, p);
    return f;
  };
  const srcs = [...new Set(posts.map((p) => p.src))];
  return { island, st, posts: map, byTree, target, srcs, subOf: (uid) => (uid >= 1 && uid <= island.subs.length ? island.subs[uid - 1] : null) };
}

/** a butterfly in its tree's tight cluster (as on the home plaza: 2.9-4.3 from a ring trunk, 6-10 round the big tree), kept apart */
function placeFriend(st: MeadowState, t: TreeSpot, r: () => number, poster: number, selfMini: number): Friend {
  const centre = t.uid === 0;
  const d = centre ? 6 + r() * 4 : 2.9 + r() * 1.4;
  let ax = 0, az = 0;
  for (let k = 0; k < 12; k++) {
    const a = r() * Math.PI * 2;
    ax = t.x + Math.cos(a) * d;
    az = t.z + Math.sin(a) * d;
    if (!st.friends.some((o) => Math.hypot(o.ax - ax, o.az - az) < 2.4)) break;
  }
  const e = edgeAt(ax, az) - 3, rr = islandD(ax, az);
  if (rr > e) (ax *= e / rr), (az = CZ + (az - CZ) * (e / rr));
  let who = 1 + (poster % 7);
  if (who >= selfMini) who++;
  const f: Friend = { id: st.seq++, who, ax, az, rad: centre ? 0.8 + r() * 1.2 : 0.5 + r() * 0.6, ph: r() * 6.28, w: (0.25 + r() * 0.25) * (r() < 0.5 ? -1 : 1), host: t.uid, taken: false, x: ax, z: az, y: HOVER_Y + 0.6 + r() * 0.5, pop: 0 };
  st.friends.push(f);
  return f;
}
