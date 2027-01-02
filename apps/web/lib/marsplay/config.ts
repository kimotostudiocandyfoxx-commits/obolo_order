import { GROWTH_THRESHOLDS } from '@/lib/planet/planets';

/**
 * MY MARS (火星, videos): the numbers of design/spec/moon-core/MARS-DESIGN-V2.md round 3. Goal paintings: marsG1 (the whole world) and marsG2 (iPhone portrait start view) in design/concepts/moon/profile-art.
 * A tent-cinema festival on a small round desert planet: MY THEATRE (マイシアター, the striped tent, enterable, past films inside) in the middle, 8 oshi theatres (推しシアター) in a ring, friends' / oshi's 88 h films float round the tent.
 * World units = the plaza's (the animal is RIDER_H tall). Everything faces +z because the camera always looks north (like the other plazas). Pure data, no three.js. The folder is `marsplay` because lib/mars is the OLD Mars.
 */
export type MarsGenreId = 'anime' | 'film' | 'travel' | 'dance' | 'mv' | 'daily' | 'food' | 'comedy';
/** the 4 painted theatre models (marsZ2-Z5), each used twice with its own cloth colour */
export type OshiBase = 'pavilion' | 'wagon' | 'awning' | 'tipi';
/** the 8 working words (placeholders until the owner names them) with the cloth colour, the theatre type and the compass angle (degrees from north, clockwise) as PAINTED in marsG1. The south wagon stands a little east so the start lane stays free. */
export const MARS_GENRES: readonly { id: MarsGenreId; word: string; hex: string; base: OshiBase; deg: number }[] = [
  { id: 'anime', word: 'アニメ', hex: '#b7a0dc', base: 'pavilion', deg: 0 },
  { id: 'film', word: '短編', hex: '#eda283', base: 'awning', deg: 46 },
  { id: 'travel', word: '旅', hex: '#ecc878', base: 'tipi', deg: 88 },
  { id: 'dance', word: 'ダンス', hex: '#c98bc4', base: 'pavilion', deg: 128 },
  { id: 'mv', word: 'MV', hex: '#c46f8f', base: 'wagon', deg: 165 },
  { id: 'daily', word: '日常', hex: '#8fb2dd', base: 'awning', deg: 225 },
  { id: 'food', word: 'ごはん', hex: '#ee9fae', base: 'tipi', deg: 272 },
  { id: 'comedy', word: 'お笑い', hex: '#93b59a', base: 'wagon', deg: 314 },
];
export const genreOf = (id: string) => MARS_GENRES.find((g) => g.id === id) ?? null;

export type Site = { id: string; kind: 'my' | 'oshi'; genre: MarsGenreId | null; base: OshiBase | null; cx: number; cz: number; /** crossing this radius (with a target inside) starts the walk */ R: number; /** nobody walks or rides inside this radius */ solid: number; /** where the visitor stands, relative to the centre */ stand: { x: number; z: number } };
/** My Theatre: 15 wide, 11.9 tall with the pole; the arched door is right of the middle (as painted) */
export const THEATRE = { width: 15, door: { x: 3.7, z: 6.6 }, top: 11.9 } as const;
export const MY_SITE: Site = { id: 'my', kind: 'my', genre: null, base: null, cx: 0, cz: 0, R: 11.5, solid: 7.9, stand: { x: 3.8, z: 9 } };
export const OSHI_RING_R = 24;
export const OSHI_SITES: readonly Site[] = MARS_GENRES.map((g) => { const a = (g.deg * Math.PI) / 180; return { id: `oshi-${g.id}`, kind: 'oshi' as const, genre: g.id, base: g.base, cx: Math.sin(a) * OSHI_RING_R, cz: -Math.cos(a) * OSHI_RING_R, R: 7, solid: 4.1, stand: { x: 0, z: 5.2 } }; });
export const ALL_SITES: readonly Site[] = [MY_SITE, ...OSHI_SITES];
export const siteById = (id: string | null): Site | null => ALL_SITES.find((s) => s.id === id) ?? null;
/** the site whose R contains the point (nearest centre wins) */
export function siteAt(x: number, z: number): Site | null { let best: Site | null = null, bd = Infinity; for (const s of ALL_SITES) { const d = Math.hypot(x - s.cx, z - s.cz); if (d < s.R && d < bd) { best = s; bd = d; } } return best; }

export const MOVE = { cruise: 6, turnRate: 1.7, accel: 7, brake: 10, walk: 3.2, dismountSec: 0.8, standSec: 0.8, arrive: 0.7 } as const;
export const START = { x: -2.2, z: 17.5, heading: Math.PI } as const;
export const RIDER_H = 2.2;

/**
 * Growth of My Theatre, 8 stages by the films inside (the template thresholds 1-3-6-11-20-33-55-88), additive, built only from the painted models: 0 a rug with cushions and a lantern post, 1 a small pavilion, 2 My Theatre itself, small (the door works from here),
 * 3 lantern posts, 4 blossom shrubs and rocks, 5 a popcorn cart, 6 blossom trees, 7 lantern strings over the roof, 8 full size.
 */
export const GROWTH_PIECES = ['rug', 'pavilion', 'theatre', 'posts', 'shrubs', 'cart', 'trees', 'strings', 'grand'] as const;
export type GrowthPiece = (typeof GROWTH_PIECES)[number];
export const hasPiece = (stage: number, p: GrowthPiece): boolean => GROWTH_PIECES.indexOf(p) <= stage && !(p === 'pavilion' && stage !== 1) && !(p === 'rug' && stage > 1);
export const THEATRE_SCALE: readonly number[] = [0, 0, 0.62, 0.68, 0.74, 0.8, 0.87, 0.93, 1];
export const stageOfWorks = (n: number): number => Math.min(8, GROWTH_THRESHOLDS.filter((t) => n >= t).length);
export const hasDoor = (stage: number): boolean => stage >= 2;

/** the inside: past films as framed stills on the curved wall, 22 columns x 4 rows = the 88 cap, newest beside the screen, going outward on both sides */
export const WALL = { cols: 22, rows: 4, cap: 88 } as const;
/** a taste (the first tap) is about 3 s of the film without sound; the second tap keeps it */
export const TASTE_SEC = 3;
