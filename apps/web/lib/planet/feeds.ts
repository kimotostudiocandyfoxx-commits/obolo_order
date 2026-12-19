import { mockIslandPosts, type Post } from '@/lib/sky/posts';
import type { Island } from '@/lib/sky/islands';
import { mockTreePosts } from '@/lib/oshi/mock';
import type { OshiPost } from '@/lib/oshi/gallery';
import { currentPlanet } from './current';
import type { PlanetId } from './planets';
import { fromOshiPost, fromSkyPost, type WorkRef } from './work';

/**
 * PlanetKit feeds (all-planets plan P1): what the scenes show comes from the current planet's feeds as WorkRef (lib/planet/work.ts),
 * not from a scene's own mock. Today every planet borrows the Jupiter lab mocks (the sky island posts, the oshi tree's 130 posts) under
 * its own planet id; a planet mock (lib/planet/mock/<id>.ts, P4) or the server replaces them here, the scenes stay as they are.
 * The scenes still speak their older shapes inside; `toSkyPost` / `toOshiPost` convert back (lossless for what they use).
 */
export interface PlanetFeeds {
  readonly planet: PlanetId;
  /** a sky island's fresh posts (<= 88 h: they fly round its trees) */
  islandPosts(island: Island, now?: number): WorkRef[];
  /** an oshi tree's pool for its curated gallery (44 most kept + 44 rotating) and its fresh flutterers */
  treePosts(treeId: string, now: number): WorkRef[];
}

const borrowed = (planet: PlanetId): PlanetFeeds => ({
  planet,
  islandPosts: (island, now) => mockIslandPosts(island, now).map((p) => fromSkyPost(p, planet)),
  treePosts: (treeId, now) => mockTreePosts(treeId, now).map((p) => fromOshiPost(p, planet, treeId)),
});
const cache = new Map<PlanetId, PlanetFeeds>();
export function planetFeeds(): PlanetFeeds {
  const id = currentPlanet().id;
  let f = cache.get(id);
  if (!f) cache.set(id, (f = borrowed(id)));
  return f;
}

/** back to the sky island scene's post shape (the mock member index rides in the author id `m<who>`) */
export const toSkyPost = (w: WorkRef): Post => ({ id: w.id, title: w.title, src: w.cover, tags: w.tags ?? [], createdAt: w.createdAt, who: Number(/^m(\d+)$/.exec(w.authorId)?.[1] ?? 0), name: w.authorName, price: w.price ?? null });
/** back to the oshi gallery's post shape */
export const toOshiPost = (w: WorkRef): OshiPost => ({ id: w.id, title: w.title, image: w.cover, authorName: w.authorName, createdAt: w.createdAt, keeps: w.keeps ?? 0, price: w.price ?? null });
