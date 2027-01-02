import { oshiRingAt } from '@/lib/planet/oshiRing';
import { GROWTH_THRESHOLDS } from '@/lib/planet/planets';

/**
 * MY MARS (火星, videos): the numbers of design/spec/moon-core/MARS-DESIGN-V2.md round 3. Goal paintings: marsG1 (the whole world) and marsG2 (iPhone portrait start view) in design/concepts/moon/profile-art.
 * A tent-cinema festival on a small round desert planet: MY THEATRE (マイシアター, the striped tent, enterable, past films inside) in the middle, 8 oshi theatres (推しシアター) in one even ring round it, friends' / oshi's 88 h films float round the tent.
 * World units = the plaza's (the animal is RIDER_H tall). Everything faces +z because the camera always looks north (like the other plazas). Pure data, no three.js. The folder is `marsplay` because lib/mars is the OLD Mars.
 */
export type MarsGenreId = 'anime' | 'film' | 'travel' | 'dance' | 'mv' | 'daily' | 'food' | 'comedy';
/** the 4 painted theatre models (marsZ2-Z5), each used twice with its own cloth colour */
export type OshiBase = 'pavilion' | 'wagon' | 'awning' | 'tipi';
/** the 8 words (approved by the owner 2027-01-02; this is the only place they stand): cloth colour and theatre type after marsR4. Their ORDER is their place on the ring, clockwise from just east of north: the four types take turns */
export const MARS_GENRES: readonly { id: MarsGenreId; word: string; hex: string; base: OshiBase }[] = [
  { id: 'anime', word: 'アニメ', hex: '#c3aee0', base: 'pavilion' },
  { id: 'film', word: '短編', hex: '#d9a3c2', base: 'awning' },
  { id: 'travel', word: '旅', hex: '#f0d6b2', base: 'tipi' },
  { id: 'daily', word: '日常', hex: '#a9bfe6', base: 'wagon' },
  { id: 'dance', word: 'ダンス', hex: '#a3d6d0', base: 'pavilion' },
  { id: 'mv', word: 'MV', hex: '#cf8fb0', base: 'awning' },
  { id: 'food', word: 'ごはん', hex: '#f4b8a8', base: 'tipi' },
  { id: 'comedy', word: 'お笑い', hex: '#b2d4b8', base: 'wagon' },
];
/** the one layout rule of every planet (lib/planet/oshiRing.ts): 8 oshi theatres in ONE even ring round My Theatre, a gap to the south */
export const RING_R = 32;
export const genreOf = (id: string) => MARS_GENRES.find((g) => g.id === id) ?? null;

export type Site = { id: string; kind: 'my' | 'oshi'; genre: MarsGenreId | null; base: OshiBase | null; cx: number; cz: number; /** crossing this radius (with a target inside) starts the walk */ R: number; /** nobody walks or rides inside this radius */ solid: number; /** where the visitor stands, relative to the centre */ stand: { x: number; z: number } };
/** My Theatre: 12.8 wide, 9.1 tall with the pole; the arched door is at the right front (as painted) */
export const THEATRE = { width: 12.8, door: { x: 4.3, z: 5.6 }, top: 9.1 } as const;
export const MY_SITE: Site = { id: 'my', kind: 'my', genre: null, base: null, cx: 0, cz: 0, R: 8.2, solid: 6.5, stand: { x: 4.3, z: 7.5 } };
export const OSHI_SITES: readonly Site[] = MARS_GENRES.map((g, i) => { const p = oshiRingAt(i, RING_R); return { id: `oshi-${g.id}`, kind: 'oshi' as const, genre: g.id, base: g.base, cx: p.x, cz: p.z, R: 4.9, solid: 3.2, stand: { x: 0, z: 4.5 } }; });
/** the striped cushion one sits on for Showtime: left of My Theatre's steps and in front of every oshi theatre, never in front of a door */
export const seatOf = (s: Site): { x: number; z: number } => (s.kind === 'my' ? { x: -4.4, z: 8.3 } : { x: s.cx - 2.3, z: s.cz + 4.9 });
export const ALL_SITES: readonly Site[] = [MY_SITE, ...OSHI_SITES];
export const siteById = (id: string | null): Site | null => ALL_SITES.find((s) => s.id === id) ?? null;
/** the site whose R contains the point (nearest centre wins) */
export function siteAt(x: number, z: number): Site | null { let best: Site | null = null, bd = Infinity; for (const s of ALL_SITES) { const d = Math.hypot(x - s.cx, z - s.cz); if (d < s.R && d < bd) { best = s; bd = d; } } return best; }

export const MOVE = { cruise: 5.2, /** going to a tapped film or cushion, or home (a theatre: cruise, so that it is 4.5-6 s to the next one, lib/planet/feel.ts) */ dash: 1.35, turnRate: 1.6, accel: 6, brake: 10, walk: 3.2, dismountSec: 0.8, standSec: 0.8, arrive: 0.7 } as const;
export const START = { x: 0, z: 30, heading: Math.PI } as const;
export const RIDER_H = 2.55;

/**
 * Growth of My Theatre, 8 stages by the films inside (the template thresholds 1-3-6-11-20-33-55-88), additive, built only from the painted models: 0 a rug with cushions and a lantern post, 1 a small pavilion, 2 My Theatre itself, small (the door works from here),
 * 3 lantern posts, 4 blossom shrubs and rocks, 5 a popcorn cart, 6 blossom trees, 7 lantern strings over the roof, 8 full size.
 */
export const GROWTH_PIECES = ['rug', 'pavilion', 'theatre', 'posts', 'shrubs', 'cart', 'trees', 'strings', 'grand'] as const;
export type GrowthPiece = (typeof GROWTH_PIECES)[number];
export const hasPiece = (stage: number, p: GrowthPiece): boolean => GROWTH_PIECES.indexOf(p) <= stage && !(p === 'pavilion' && stage !== 1) && !(p === 'rug' && stage > 1);
export const THEATRE_SCALE: readonly number[] = [0, 0, 0.62, 0.68, 0.74, 0.8, 0.87, 0.93, 1];
export const stageOfWorks = (n: number): number => Math.min(8, GROWTH_THRESHOLDS.filter((t) => n >= t).length);
/** where the visitor stands before going into My Theatre: at the arched door, or (stages 0 and 1, before the theatre itself stands) right in front of the rug and the small pavilion. You can go in at every stage, as on Jupiter */
export const myStand = (stage: number): { x: number; z: number } => (stage >= 2 ? MY_SITE.stand : { x: 0, z: 7 });

/** the inside: past films as framed stills on the curved wall, 22 columns x 4 rows = the 88 cap, newest beside the screen, going outward on both sides */
export const WALL = { cols: 22, rows: 4, cap: 88 } as const;
/** a taste (the first tap) is about 3 s of the film without sound; the second tap keeps it */
export const TASTE_SEC = 3;
/** PLANETS.mars.home (a test keeps them equal) */
export const NAMES = { mine: 'マイシアター', oshi: '推しシアター' } as const;
