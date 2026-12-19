import { castArt } from '@/lib/interior/mock';
import { CATEGORIES } from '@/lib/trip3d/categoryTrees';
import { titleForImage } from '@/lib/trip3d/artTitles';
import { HOUR, type OshiPost } from './gallery';
import { currentPlanet } from '@/lib/planet/current';
import { DEFAULT_PUSHED } from '@/lib/meadow/world';

/**
 * Lab mock posts of an oshi tree (production: the server's posts in that category / sub tree). Deterministic per tree id: 130 posts over
 * ~60 days with long-tailed keep counts, a few younger than 88 h (the butterflies). Pictures: the cast's 36 works; names from the
 * Showtime mock's tree-flyer names.
 */
const NAMES = ['ほたる', 'こむぎ', 'ゆず', 'もも', 'すず', 'まめ', 'くるみ', 'あんず', 'さくら', 'のの', 'ひより', 'つばき'];
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

export function mockTreePosts(treeId: string, now: number, n = 130): OshiPost[] {
  const R = rng(hash(treeId));
  const base = hash(treeId) % 36;
  return Array.from({ length: n }, (_, i) => {
    const fresh = i < 7;
    const ageH = fresh ? 2 + i * 11 : 90 + R() * 1400;
    // a long tail: a few loved posts, most kept a little
    const keeps = Math.round(Math.pow(R(), 3.2) * 900 + R() * 12) + (fresh ? 0 : 1);
    return { id: `${treeId}-p${i}`, title: titleForImage(castArt(base + i * 7)), image: castArt(base + i * 7), authorName: NAMES[(base + i * 3) % NAMES.length], createdAt: now - ageH * HOUR, keeps, price: i % 9 === 4 ? 8 : null };
  });
}

/** the tree's word and colour (the meadow's oshi trees are categories; island sub trees pass their own word / crown) */
export function treeInfo(treeId: string): { word: string; crown: string } {
  const c = CATEGORIES.find((x) => x.id === treeId);
  // the planet's own oshi word for that ring place (Mercury: the sail word), as the plaza's ring spots carry it (lib/meadow/world treeSpots)
  const own = currentPlanet().oshiWords?.[DEFAULT_PUSHED.indexOf(treeId)];
  if (own) return { word: own, crown: c?.crown[1] ?? '#8fbf6a' };
  return c ? { word: c.name, crown: c.crown[1] } : { word: treeId, crown: '#8fbf6a' };
}
