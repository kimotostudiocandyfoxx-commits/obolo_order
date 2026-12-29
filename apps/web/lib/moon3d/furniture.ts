import { PLANETS, type PlanetId, type WorkKind } from '@/lib/planet/planets';
import { SPOTS, SOFA_CENTER, type SpotDef } from './itemPlacement';

/**
 * The Moon's FURNITURE (design/spec/moon-core/FURNITURE-LAUNCH.md): the 8 default pieces round the sofa, ONE piece = ONE planet. To fly a Bluena work to a planet the member uses that planet's
 * piece (a potted plant sends to Jupiter, a record player to Saturn ...). The link is FIXED here (members cannot relink or move a piece in v1). Pure data and rules (tested), no three.js.
 * Units: avatar heights, like lib/moon3d/itemPlacement.ts (the pieces stand on its 8 SPOTS; +z is toward the first-view camera).
 */
export type FurnitureTheme = 'plant' | 'jelly' | 'record' | 'radio' | 'books' | 'projector' | 'crystal' | 'arcade' | 'bonsai' | 'musicbox';
export type FurnitureState = 'active' | 'sleeping';
export type FurnitureDef = {
  id: string;
  /** the planet it is linked to (lib/planet/planets.ts PLANET_IDS) */
  planet: PlanetId;
  /** the DEFAULT design (variant 0 of `variants`) */
  theme: FurnitureTheme;
  /** the designs the member can swap between for this planet (all linked to the same planet, same function); the first is the default */
  variants: readonly FurnitureTheme[];
  /** the spot it stands on (this planet's place: a piece linked to this planet can ONLY stand here) (lib/moon3d/itemPlacement.ts SPOTS) */
  spot: string;
  /** the work kind this planet takes (lib/planet/planets.ts PLANETS[planet].kind): the ONLY kind a piece accepts */
  kind: WorkKind;
  /** the footprint radius (avatar heights) and the height of the model: walk collider, picking, the fly-away's start */
  footprintR: number;
  height: number;
};
/**
 * Solar order from the sun, clockwise seen from above starting at s1 (front-right): Jupiter, Saturn, Uranus, Neptune, Pluto (outward), then Mars, Venus, Mercury (inward) coming back to the
 * front-left. The two released planets sit at the two FRONT spots (the first view of a phone), so the pieces that work are the ones in reach.
 */
const ROW: readonly [PlanetId, FurnitureTheme, number, number][] = [
  ['jupiter', 'plant', 0.3, 0.8], ['saturn', 'record', 0.34, 0.5], ['uranus', 'crystal', 0.26, 0.9], ['neptune', 'arcade', 0.3, 0.95],
  ['pluto', 'books', 0.28, 0.6], ['mars', 'projector', 0.3, 0.85], ['venus', 'radio', 0.3, 0.7], ['mercury', 'jelly', 0.28, 0.85],
];
/** more than one design only where one is drawn so far (Jupiter: a bonsai besides the plant; Mercury: a music box besides the jelly lamp); the others have one until their planet opens */
const VARIANTS: Partial<Record<PlanetId, readonly FurnitureTheme[]>> = { jupiter: ['plant', 'bonsai'], mercury: ['jelly', 'musicbox'] };
/** the pieces are drawn this much bigger than the shapes of furnitureModel.ts (about knee to hip high on the hero: a thumb can hit them, and they read beside the big sofa); `footprintR` / `height` of a def are the DRAWN size */
export const FURN_SCALE = 1.25;
export const FURNITURE: readonly FurnitureDef[] = ROW.map(([planet, theme, footprintR, height], k) => ({ id: `furn-${planet}`, planet, theme, spot: SPOTS[k].id, kind: PLANETS[planet].kind, footprintR: +(footprintR * FURN_SCALE).toFixed(3), height: +(height * FURN_SCALE).toFixed(3), variants: VARIANTS[planet] ?? [theme] }));
export const furnitureById = (id: string): FurnitureDef | null => FURNITURE.find((f) => f.id === id) ?? null;
export const furnitureOfPlanet = (p: string): FurnitureDef | null => FURNITURE.find((f) => f.planet === p) ?? null;
export const furnitureOfKind = (kind: string): FurnitureDef | null => FURNITURE.find((f) => f.kind === kind) ?? null;
export const spotOf = (f: FurnitureDef): SpotDef => SPOTS.find((s) => s.id === f.spot) ?? SPOTS[0];

/** a piece is awake when its planet is released (lib/planet/planets.ts `available`; today Jupiter and Mercury); the rest sleep: dim, covered, not interactive */
export const stateOf = (f: FurnitureDef, released: (p: PlanetId) => boolean = (p) => PLANETS[p].available): FurnitureState => (released(f.planet) ? 'active' : 'sleeping');
export const statesOf = (released?: (p: PlanetId) => boolean): Record<string, FurnitureState> => Object.fromEntries(FURNITURE.map((f) => [f.id, stateOf(f, released)]));

/** the minimal words (no emoji, no 'AI'): the planet's name is the piece's only label */
export const FURN_TEXT = {
  edit: 'かざる', editDone: 'おわり', wrongSpot: 'ここは ちがう ほしの ばしょ', turnL: 'まわす', turnR: 'まわす', swap: 'かえる',
  sleeping: 'まだ ねむっている',
  pickerEmpty: 'とばせるものが ない',
  flying: 'とんでいる',
  done: 'とんでいった',
  walk: 'あるいていく',
  fly: 'とばす',
  hint: 'とばしに いく',
  err: { NETWORK: 'つながらない', ALREADY_POSTED: 'もう とんでいる', PLAZA_FULL: 'いっぱい', PLANET_NOT_OPEN: 'まだ ねむっている', NOT_FOUND: 'みつからない', UNAUTHENTICATED: 'ログインが ひつよう', OTHER: 'できなかった' },
} as const;
export type FurnErr = keyof typeof FURN_TEXT.err;
export const errText = (code: string): string => (FURN_TEXT.err as Record<string, string>)[code] ?? FURN_TEXT.err.OTHER;

/** what the launch rules need to know about a Bluena item (BrowseItem / CoreWork both fit) */
export type FlyItem = { id: string; kind: string; /** made by the member (a collected one can never be flown: decision D3) */ mine: boolean; /** posted before (flying now, finished, or taken back): never again */ posted?: boolean };
export type FlyCheck = { ok: true; furniture: FurnitureDef } | { ok: false; reason: 'not-own' | 'no-furniture' | 'sleeping' | 'already-posted' };
/** can this item be flown, and from which piece? The item's KIND decides the planet (art -> Jupiter, song -> Mercury, voice -> Saturn ...) */
export function canFly(item: FlyItem, states: Record<string, FurnitureState> = statesOf()): FlyCheck {
  if (!item.mine) return { ok: false, reason: 'not-own' };
  const f = furnitureOfKind(item.kind);
  if (!f) return { ok: false, reason: 'no-furniture' };
  if (states[f.id] !== 'active') return { ok: false, reason: 'sleeping' };
  if (item.posted) return { ok: false, reason: 'already-posted' };
  return { ok: true, furniture: f };
}
/** the items a piece's picker lists: own, not posted before, of the piece's kind; none at all when it sleeps */
export function pickerItems<T extends FlyItem>(f: FurnitureDef, items: readonly T[], states: Record<string, FurnitureState> = statesOf()): T[] {
  if (states[f.id] !== 'active') return [];
  return items.filter((it) => it.mine && it.kind === f.kind && !it.posted);
}

/**
 * Where the hero stands to use a piece: 0.95 from its centre, preferring the side that faces the camera (so the hero is seen, not hidden behind it), then the sofa side, then the two sides;
 * the first candidate clear of every circle (other pieces, the pad, the rocket ...) and inside the walkable disc. `circles` are in avatar heights. Always returns a point.
 */
export const STAND_D = 0.95;
export function standPoint(f: FurnitureDef, circles: readonly { x: number; z: number; r: number }[], walkR = 0.28, rim = 12): { x: number; z: number; yaw: number } {
  const s = spotOf(f);
  const toCam = Math.atan2(0.9 - s.x, 10.8 - s.z), toSofa = Math.atan2(SOFA_CENTER.x - s.x, SOFA_CENTER.z - s.z);
  const cands = [toCam, toSofa, toCam + Math.PI / 2, toCam - Math.PI / 2, toCam + Math.PI];
  let best = { x: s.x + Math.sin(toCam) * STAND_D, z: s.z + Math.cos(toCam) * STAND_D }, bestClear = -Infinity;
  for (const a of cands) {
    const x = s.x + Math.sin(a) * STAND_D, z = s.z + Math.cos(a) * STAND_D;
    const clear = Math.min(rim - Math.hypot(x, z), ...circles.map((c) => Math.hypot(c.x - x, c.z - z) - c.r - walkR));
    if (clear >= 0) return { x, z, yaw: Math.atan2(s.x - x, s.z - z) };
    if (clear > bestClear) { bestClear = clear; best = { x, z }; }
  }
  return { ...best, yaw: Math.atan2(s.x - best.x, s.z - best.z) };
}

/** ?furn=0 turns the furniture off. The decorative placement (?place=1) IS the furniture now (owner 2026-12-29): one system, the old catalog placement only runs with ?place=legacy */
export const furnitureOn = (q: string | null): boolean => q !== '0';
/** ?furnstate=all wakes every piece, ?furnstate=none lets every piece sleep (previews and tests); anything else = the real state (released planets awake) */
export const statesFromParam = (q: string | null): Record<string, FurnitureState> => (q === 'all' ? stateMap(() => true) : q === 'none' ? stateMap(() => false) : statesOf());
const stateMap = (released: (p: PlanetId) => boolean) => statesOf(released);
