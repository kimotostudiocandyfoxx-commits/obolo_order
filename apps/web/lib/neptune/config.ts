import { GROWTH_THRESHOLDS } from '@/lib/planet/planets';

/**
 * NEPTUNE (海王星, games): the frozen proposal numbers of design/spec/moon-core/NEPTUNE-DESIGN-V2.md. World units = the plaza's (the animal is drawn RIDER_H tall here).
 * Theme: a dreamy soft-pastel UNDER-THE-SEA world. My Neptune: the enterable soap-bubble house MY BUBBLE (マイシャボン) stands in the MIDDLE of a shallow sandy hollow, friends' / oshi's games posted in the last 88 hours
 * float round it as pearl capsules (around.ts), the 8 oshi bubbles (推しシャボン) stand in a ring. The ground is a small SPHERE-style planet (the shared globe bend of components/meadow/look.ts: `GLOBE`).
 * Pure data, no three.js. The final look comes from the image rounds (neptW*, neptB*, neptO*); here the footprint, door, growth beats and the shelf grid are frozen.
 */
export type NeptuneGenreId = 'action' | 'puzzle' | 'race' | 'rhythm' | 'shooting' | 'quiz' | 'story' | 'sim';
/** the 8 working words in their FIXED order (proposal: the 6 genres of planetWorks PLANET_GAME_GENRES + story / adventure + slow simulation; retro, horror, together, pixel-art stay as tags on a game, not as places); PLANETS.neptune.oshiWords is the same list (a test keeps them equal) */
export const NEPTUNE_GENRES: readonly { id: NeptuneGenreId; word: string; hex: string }[] = [
  { id: 'action', word: 'アクション', hex: '#f2a08f' },
  { id: 'puzzle', word: 'パズル', hex: '#a99be0' },
  { id: 'race', word: 'レース', hex: '#7fd0d8' },
  { id: 'rhythm', word: 'リズム', hex: '#9fdcc0' },
  { id: 'shooting', word: 'シューティング', hex: '#8fa8e8' },
  { id: 'quiz', word: 'クイズ', hex: '#f3d58a' },
  { id: 'story', word: 'ものがたり', hex: '#f0b99a' },
  { id: 'sim', word: 'のんびり', hex: '#86cdb8' },
];
export const genreOf = (id: string) => NEPTUNE_GENRES.find((g) => g.id === id) ?? null;

/** the globe: the shared bend (components/meadow/look.ts BEND.uBend) the scene sets: the sea floor and everything on it rolls away like a small planet. y drop at distance d = GLOBE.bend * d^2 */
export const GLOBE = { bend: 0.0025 } as const;

export type HollowSpec = { /** rim radius (the hollow ends here, slope zero) */ R: number; /** depth at the centre */ depth: number; /** flat floor radius under the building */ floorR: number };
export const MY_HOLLOW: HollowSpec = { R: 15, depth: 1.4, floorR: 8 };
export const OSHI_HOLLOW: HollowSpec = { R: 7, depth: 0.4, floorR: 3.6 };
/** the owner's layout rule for every planet (PLANET-RECIPE-V2, Layout rule): eight oshi places in ONE even ring (45 degrees, one radius, half-step offset so the south is a gap), not tighter than 2.8 x the centre building (tower 12.8 high -> 36+) */
import { oshiRingAt } from '@/lib/planet/oshiRing';
export const OSHI_RING_R = 38;
export type Site = HollowSpec & { id: string; kind: 'my' | 'oshi'; genre: NeptuneGenreId | null; cx: number; cz: number };
export const MY_SITE: Site = { id: 'my', kind: 'my', genre: null, cx: 0, cz: 0, ...MY_HOLLOW };
/** 8 oshi bubbles on a ring, 45 degrees apart, turned 22.5 degrees so there is a GATE (no bubble) straight south: the start lane from the player to My Bubble's door runs through it */
export const OSHI_SITES: readonly Site[] = NEPTUNE_GENRES.map((g, i) => { const p = oshiRingAt(i, OSHI_RING_R); return { id: `oshi-${g.id}`, kind: 'oshi' as const, genre: g.id, cx: p.x, cz: p.z, ...OSHI_HOLLOW }; });
export const ALL_SITES: readonly Site[] = [MY_SITE, ...OSHI_SITES];
export const siteById = (id: string | null): Site | null => ALL_SITES.find((s) => s.id === id) ?? null;

/** the swim numbers (tune in the lab, freeze after the owner's iPad pass). The Bati glides at `height` above the sea floor (one thumb steers on the floor plane), a slow bob on top */
export const MOVE = { cruise: 5.5, turnRate: 1.5, accel: 6, brake: 9, approach: 3.2, arrive: 0.6, rimHyst: 1.2, coolSec: 2.2, height: 2.4, bob: 0.18 } as const;
export const START = { x: 0, z: 42, heading: Math.PI } as const;
/** the animal is drawn this tall (the plaza's hero is 2.9) */
export const RIDER_H = 2.2;

/** My Bubble: footprint and door (local units, entrance toward +z) */
export const BUBBLE = { halfW: 4.7, door: { x: 0, z: 4.3 }, doorStand: { x: 0, z: 7.2 }, tap: 2.8, height: 12.8 } as const;
/** My Bubble = the STACKED BUBBLE TOWER (owner 2027-01-02, sheet neptB2 top-middle): three joined bubble rooms that appear one by one (stage 1 the lower room, 4 the middle room, 6 the top room), a spiral stair up the right side (from stage 5). Centres / radii in bubble-local units (y from the sand); the GLB carries the solid parts, these spheres are the translucent skins in both cases */
export const ROOMS: readonly { piece: GrowthPiece; x: number; y: number; z: number; r: number }[] = [
  { piece: 'body', x: 0, y: 3.1, z: 0, r: 2.6 }, { piece: 'upper', x: 1.9, y: 6.4, z: -0.6, r: 2.0 }, { piece: 'annex', x: -0.9, y: 9.0, z: -0.8, r: 1.7 },
];
/** an oshi bubble: a small bubble plus a coral bench; the Bati docks at the bench spot */
export const NOOK = { bench: { x: 0, z: 3.8 }, tap: 2.4, games: 8 } as const;

/** My Bubble growth: 8 stages by the games inside, thresholds 1-3-6-11-20-33-55-88 (additive). LOOK-NEUTRAL beats: seed bubble on a sand mound, small bubble, door + steps, windows + lamps, big bubble on a shell base, balcony / outside stair, annex bubble, lamp posts + ribbons, star-lantern crown + flag */
export const GROWTH_PIECES = ['seed', 'body', 'door', 'windows', 'upper', 'balcony', 'annex', 'lanterns', 'crown'] as const;
export type GrowthPiece = (typeof GROWTH_PIECES)[number];
export const PIECES_AT: readonly (readonly GrowthPiece[])[] = GROWTH_PIECES.map((_, i) => GROWTH_PIECES.slice(0, i + 1));
export const stageOfWorks = (n: number): number => Math.min(8, GROWTH_THRESHOLDS.filter((t) => n >= t).length);
/** MY bubble's door works from the very first seed (owner / Jupiter reference 3.6) */
export const hasDoor = (_stage: number): boolean => true;

/** the inside: a round shelf wall of game cartridges, 8 columns x 11 rows = the 88 cap */
export const SHELF = { cols: 8, rows: 11, cap: 88, view: { cols: 5, rows: 3 }, roomR: 5.2 } as const;
/** a game's taste (tap a capsule): cover + title + its attract demo for about 3 s, silent; keep = tap the same capsule again; play opens the sandboxed game (design section 7) */
export const TASTE = { sec: 3 } as const;
/** the water: drifting sea-snow (tiny pale flat dots) and rising bubbles; the box they live in */
export const SEA = { box: 70, height: 34, snowFall: 0.25, bubbleRise: 1.6, size: 0.2 } as const;
