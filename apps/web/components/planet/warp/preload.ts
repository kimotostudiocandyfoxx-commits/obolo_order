import type { PlanetId } from '@/lib/planet/planets';

/**
 * Warm a planet's plaza before the warp reaches it (design/spec/planet-warp.md §4): its own pictures and models go through the browser cache
 * (pictures are decoded once and let go: nothing is held in memory), so the new scene's loaders find them at once. Idempotent per planet and page session; failures are silent (the
 * scene loads them anyway, the wipe holds for it). The three.js code is shared by every planet (already in the page).
 *
 * The list is the planet's OWN files (what Jupiter's plaza does not load): measured with the network log of /lab/planet/<id>.
 */
const CASTS = ['croco', 'ebi', 'freezy', 'hatg', 'kaiser', 'longg', 'monban', 'onimonk', 'sapon', 'shari', 'bossg', 'kimorin'];
export const PRELOAD: Partial<Record<PlanetId, string[]>> = {
  jupiter: [
    '/lab/planet-mini/bati-jupiter-v5.glb', '/lab/planet-mini/tree-mytree-g3d.glb', '/lab/planet-mini/jupiter-wing2.webp',
    '/lab/trip-jupiter/meadow-tex/c-ground.webp', '/frame/jupiter/frame.webp', '/frame/jupiter/wing.webp', '/lab/meadow/uchiwa/uchiwa.json',
    ...[1, 2, 3, 4, 5, 6].map((i) => `/lab/meadow/uchiwa/u${i}.webp`), ...CASTS.map((c) => `/planets/cast/${c}/art.webp`),
  ],
  mercury: [
    '/lab/planet-mini/mercury-slime.glb', '/lab/planet/mercury/my-island.glb', '/lab/planet/mercury/islet.glb',
    '/lab/planet/mercury/tex/c-ground.webp', '/lab/planet/mercury/tex/c-bark.webp', '/frame/mercury/frame.webp', '/frame/mercury/wing.webp',
    ...CASTS.map((c) => `/planets/cast/${c}/jacket-2.webp`),
  ],
};

const done = new Map<PlanetId, Promise<void>>();

export function preloadPlanet(id: PlanetId): Promise<void> {
  const hit = done.get(id);
  if (hit) return hit;
  const urls = [...(PRELOAD[id] ?? [])];
  const p = Promise.all(
    urls.map((u) =>
      /\.(webp|png|jpe?g)$/.test(u)
        ? new Promise<void>((res) => {
            const im = new Image();
            im.decoding = 'async';
            im.src = u;
            (im.decode ? im.decode() : Promise.resolve()).then(() => res(), () => res());
          })
        : fetch(u, { cache: 'force-cache' }).then((r) => r.arrayBuffer()).then(() => undefined, () => undefined),
    ),
  ).then(() => undefined);
  done.set(id, p);
  return p;
}
