// The 8 favourite-record cottages (owner 2026-12-31): eight FACE-FREE candy-stripe gumdrop houses (saturnVQmix3 + saturnVQmix4 variants), one per genre record. Pure data + grouping (no three.js): `world.ts` loads `fav-cottage-<variant>.glb` per variant that is listed in COTTAGE_AVAILABLE and falls back to the one shared `fav-cottage` (or the procedural cottage) for the rest.
import type { GenreId } from '@/lib/saturnplay/config';
export const COTTAGE_VARIANTS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export type CottageVariant = (typeof COTTAGE_VARIANTS)[number];
/** genre -> variant (sheet cell): a = mix3 TL (door right, one high window), b = mix3 TR (porch roof, two tall arched windows), c = mix3 BL (tilted dome, diagonal square windows), d = mix3 BR (low door, one big round window, bunting posts), e = mix4 TL (tall slim, stacked windows), f = mix4 TR (two annex domes), g = mix4 BL (spiral stair + balcony), h = mix4 BR (porch roof on posts + chimney horn) */
export const COTTAGE_OF_GENRE: Record<GenreId, CottageVariant> = { food: 'h', pet: 'b', vent: 'c', retire: 'a', fan: 'f', game: 'g', murmur: 'e', voiceplay: 'd' };
/** the variants whose GLB is shipped in public/saturn (`fav-cottage-<v>.glb` + `.anchors.json`); add a letter as each model lands. Empty = everything uses the shared fallback. */
export const COTTAGE_AVAILABLE: readonly CottageVariant[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
export const cottagePropName = (v: CottageVariant) => `fav-cottage-${v}` as const;
/** which plate indices (into a genre list) each loaded variant draws; everything else goes to the fallback group (key 'fallback') */
export function cottageGroups(genres: readonly (GenreId | null)[], available: readonly CottageVariant[] = COTTAGE_AVAILABLE): Map<CottageVariant | 'fallback', number[]> {
  const m = new Map<CottageVariant | 'fallback', number[]>();
  genres.forEach((g, i) => { const v = g ? COTTAGE_OF_GENRE[g] : undefined; const k = v && available.includes(v) ? v : 'fallback'; (m.get(k) ?? m.set(k, []).get(k)!).push(i); });
  return m;
}
