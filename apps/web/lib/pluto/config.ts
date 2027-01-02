import { GROWTH_THRESHOLDS } from '@/lib/planet/planets';
import { oshiRingAt } from '@/lib/planet/oshiRing';

/**
 * PLUTO (冥王星, books): the frozen proposal numbers of design/spec/moon-core/PLUTO-DESIGN-V2.md. World units = the plaza's (the animal is drawn RIDER_H tall here).
 * Theme: snowfall, lilac-pink dusk, books. My Pluto: the mushroom-shaped My Library (マイ図書館) stands in the MIDDLE in a shallow snow-globe GLADE, friends' / oshi's 88 h books float round it (around.ts); the 8 favourite places (推し図書館) are small book places on snow clearings in a ring.
 * Pure data, no three.js. The building is the MUSHROOM library (owner 2027-01-01); the final art comes from the image rounds, here its footprint, door, growth beats and the shelf grid are frozen.
 */
export type PlutoGenreId = 'fantasy' | 'romance' | 'mystery' | 'poem' | 'essay' | 'picture' | 'horror' | 'manga';
/** the 8 working words in their FIXED order: PLANETS.pluto.oshiWords is the same list (a test keeps them equal) */
export const PLUTO_GENRES: readonly { id: PlutoGenreId; word: string; hex: string }[] = [
  { id: 'fantasy', word: 'ファンタジー', hex: '#8f9be0' },
  { id: 'romance', word: '恋愛', hex: '#f09ab4' },
  { id: 'mystery', word: 'ミステリー', hex: '#9a7fc8' },
  { id: 'poem', word: '詩', hex: '#86c0e6' },
  { id: 'essay', word: 'エッセイ', hex: '#d9c3a0' },
  { id: 'picture', word: '絵本', hex: '#f3cf7a' },
  { id: 'horror', word: 'ホラー', hex: '#a7a0bd' },
  { id: 'manga', word: 'マンガ', hex: '#9fd4b8' },
];
export const genreOf = (id: string) => PLUTO_GENRES.find((g) => g.id === id) ?? null;

export type GladeSpec = { /** rim radius (the hollow ends here, slope zero) */ R: number; /** depth at the centre */ depth: number; /** flat floor radius under the building */ floorR: number };
/** My place: a shallow round glade, the library on its flat floor (a snow-globe feel, not a bowl to lie in) */
export const MY_GLADE: GladeSpec = { R: 8.5, depth: 1.0, floorR: 7 };
/** an oshi clearing: a small flat snow floor, a very soft dip */
export const OSHI_GLADE: GladeSpec = { R: 3.6, depth: 0.35, floorR: 3 };
/** OWNER RULE (2027-01-02): 8 places in ONE even ring (lib/planet/oshiRing.ts), at 2.8 x the library's drawn height (about 18.3) like Jupiter's 25 for a 9 high tree; the sphere's curvature is Jupiter's RELATIVE value (PLUTO_K) so the ring stays readable */
export const OSHI_RING_R = 52;
export type Site = GladeSpec & { id: string; kind: 'my' | 'oshi'; genre: PlutoGenreId | null; cx: number; cz: number };
export const MY_SITE: Site = { id: 'my', kind: 'my', genre: null, cx: 0, cz: 0, ...MY_GLADE };
/** 8 places on the ring at OSHI_DEG (none due south on the start lane) */
export const OSHI_SITES: readonly Site[] = PLUTO_GENRES.map((g, i) => { const p = oshiRingAt(i, OSHI_RING_R); return { id: `oshi-${g.id}`, kind: 'oshi' as const, genre: g.id, cx: p.x, cz: p.z, ...OSHI_GLADE }; });
export const ALL_SITES: readonly Site[] = [MY_SITE, ...OSHI_SITES];
export const siteById = (id: string | null): Site | null => ALL_SITES.find((s) => s.id === id) ?? null;

/** the sled / walk numbers (tune in the lab, then freeze after the owner's iPad pass) */
export const MOVE = { cruise: 7.4, turnRate: 1.6, accel: 8.7, brake: 10, walk: 3, dismountSec: 0.7, standSec: 0.8, arrive: 0.35 } as const;
export const START = { x: 0, z: 17, heading: Math.PI } as const;
/** the animal is drawn this tall (the plaza's hero is 2.9) */
export const RIDER_H = 2.2;

/** My Library: footprint and door (hall-local units, entrance toward +z) */
export const LIBRARY = { halfW: 3.2, door: { x: 0, z: 3.4 }, doorStand: { x: 0, z: 5.6 }, tap: 2.2, height: 9 } as const;
/** an oshi place: the visitor stands here, right of the door steps */
export const NOOK = { bench: { x: 1.3, z: 3.6 }, tap: 2.2, books: 8 } as const;
/** where the penguin stops and waits, beside the house and clear of its roof (from the place's centre) */
export const PARK = { my: { x: -2.3, z: 7.4 }, oshi: { x: -2.45, z: 3.3 } } as const;
/** the buildings are solid: the ride goes round them (radius of the body without the steps) */
export const SOLID_R = { my: 5.4, oshi: 3.4 } as const;
/** the painted benches: one right of My Library's steps, one right of every oshi library (from the place's centre); sitting there = Showtime */
export const BENCH = { my: { x: 5, z: 8.4 }, oshi: { x: 2.95, z: 1.6 } } as const;
export const SEATS: readonly { id: string; site: string; x: number; z: number }[] = [MY_SITE, ...OSHI_SITES].map((s) => ({ id: `seat-${s.id}`, site: s.id, x: s.cx + BENCH[s.kind].x, z: s.cz + BENCH[s.kind].z }));
/** the Moon's rocket stands here: free snow left of the start lane; the Moon furniture stands left of My Library's steps */
export const ROCKET_SITE = { x: -6.4, z: 17 } as const;
export const FURNITURE_AT = { x: -4.6, z: 7.4 } as const;

/**
 * My Library growth: 8 stages by the works inside, the template thresholds 1-3-6-11-20-33-55-88 (additive: each stage keeps every piece before it). The piece names are LOOK-NEUTRAL beats (they work for a book tower, a mushroom
 * library or a cabin): the procedural stand-in draws them as stacked books; the chosen design (image rounds) gives them their real shapes.
 */
export const GROWTH_PIECES = ['seed', 'body', 'door', 'windows', 'upper', 'balcony', 'annex', 'lanterns', 'crown'] as const;
export type GrowthPiece = (typeof GROWTH_PIECES)[number];
/** which pieces exist at a stage 0..8 */
export const PIECES_AT: readonly (readonly GrowthPiece[])[] = GROWTH_PIECES.map((_, i) => GROWTH_PIECES.slice(0, i + 1));
export const stageOfWorks = (n: number): number => Math.min(8, GROWTH_THRESHOLDS.filter((t) => n >= t).length);
/** the door is usable from stage 2 on (a seed and a bare body have no door yet) */
/** the door of My Library works at every growth stage (JUPITER-REFERENCE 3.7) */
export const hasDoor = (_stage: number): boolean => true;

/** the inside: a round shelf wall, 8 columns x 11 rows = the 88 cap; the view shows 5 columns x 3 rows */
export const SHELF = { cols: 8, rows: 11, cap: 88, view: { cols: 5, rows: 3 }, roomR: 5.2 } as const;
/** the reader (design section 7): a work is at most 100 pages or 40,000 characters; a taste is the cover plus the first lines for about 3 s */
export const READER = { maxPages: 100, maxChars: 40_000, charsPerPage: 420, tasteLines: 2, tasteSec: 3, fontSteps: [1, 1.2] as const } as const;
/** snowfall: flakes per tier live in tier.ts; the box they fall through (world units) and their speeds */
export const SNOW = { box: 70, height: 40, fall: 2.2, drift: 0.6, size: 0.22 } as const;

/**
 * The CHOSEN look (owner 2027-01-01, sheet plutoM1): My Library = the top-left variant (lilac cap, spiral stair up the right side, balcony, uneven windows). The 8 oshi libraries are 4 Tripo BASE shapes, each used twice with a tint and a topping
 * (instanced like the Venus donuts): base1 leaf cap + bookshelf annex, base2 scalloped cap + book cart, base3 lodge + chimney, base4 blue cap + stair.
 */
export type OshiBase = 'base1' | 'base2' | 'base3' | 'base4';
export const OSHI_LOOK: Record<PlutoGenreId, { base: OshiBase; topping: string }> = {
  fantasy: { base: 'base1', topping: 'stars' }, picture: { base: 'base1', topping: 'stripes' },
  romance: { base: 'base2', topping: 'bows' }, essay: { base: 'base2', topping: 'teacup' },
  mystery: { base: 'base3', topping: 'lantern' }, manga: { base: 'base3', topping: 'panels' },
  poem: { base: 'base4', topping: 'leaves' }, horror: { base: 'base4', topping: 'pumpkin' },
};
