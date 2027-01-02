import { GROWTH_THRESHOLDS } from '@/lib/planet/planets';

/**
 * VENUS (金星, radio): the frozen numbers of design/spec/moon-core/VENUS-DESIGN-V2.md. World units = the plaza's (the hero animal is 2.9 tall on Jupiter / Mercury; the rider here is drawn at RIDER_H).
 * The My Hall (マイホール) is a gentle cloud BOWL with a DJ booth on a flat pedestal; the 8 favourite halls (推しホール) are the same shape, smaller. Pure data, no three.js.
 */
export type HallKind = 'my' | 'oshi';
export type VenusGenreId = 'late' | 'love' | 'advice' | 'chat' | 'fan' | 'scary' | 'study' | 'sleep';
/** the 8 working words in their FIXED order: PLANETS.venus.oshiWords is the same list (a test keeps them equal) */
export const VENUS_GENRES: readonly { id: VenusGenreId; word: string; hex: string }[] = [
  { id: 'late', word: '深夜ラジオ', hex: '#7c86c8' },
  { id: 'love', word: '恋バナ', hex: '#f08aa4' },
  { id: 'advice', word: 'お悩み相談', hex: '#8cc7a6' },
  { id: 'chat', word: '雑談', hex: '#f3b562' },
  { id: 'fan', word: '推し語り', hex: '#e87d6f' },
  { id: 'scary', word: '怖い話', hex: '#a283c9' },
  { id: 'study', word: '勉強ラジオ', hex: '#6fb5d6' },
  { id: 'sleep', word: 'おやすみ', hex: '#b9a6dd' },
];
export const genreOf = (id: string) => VENUS_GENRES.find((g) => g.id === id) ?? null;

/**
 * The halls are PANCAKE PLATFORMS (owner 2027-01-01: stop digging bowls; a broad layered pancake base you walk UP onto and lie on, like the wide stage of the goal painting): `R` = the outer foot (the rider dismounts here), `pedestalR` = the flat top radius,
 * `lift` = the height of the top above the cloud plain, `layers` = optional stacked discs [radius, height] (My Hall: 3 discs and wide steps on the south side). `depth` is kept at 0 (the old bowl depth, unused).
 */
export type BowlSpec = { R: number; depth: number; pedestalR: number; lift: number; layers?: readonly (readonly [number, number])[]; /** wide steps on the side facing +z: half angle (rad) */ steps?: number };
export const MY_BOWL: BowlSpec = { R: 31, depth: 0, pedestalR: 15, lift: 3.8, layers: [[26, 1.3], [21, 2.6], [15, 3.8]], steps: 0.62 };
/** the 推しホール are DONUT rings (venusT6, about 24 wide): the platform foot (R 16.5) lies outside the ring (outer radius 12, the flat top reaches 12.5) so the rider dismounts, walks round to the stair gap in the ring and lies in the hole */
export const OSHI_BOWL: BowlSpec = { R: 16.5, depth: 0, pedestalR: 12.5, lift: 1.4 };
export const OSHI_RING_R = 52;
/** the donut ring (world units): outer radius, the gate (stair) on the side facing My Hall, and the ring where the rider walks round outside it */
export const DONUT = { outerR: 12, gateR: 11.4, walkR: 12.5, innerR: 4.6, sink: 2.4 } as const;
/** the 8 sweets buildings that stand beside the donut halls (sweets direction section 31): 4 Tripo bases x2, the second of each base retinted (null = its own colours) */
export const OSHI_SWEETS: Record<string, { base: 'shop' | 'puff' | 'macaron' | 'crepe'; tint: string | null }> = {
  fan: { base: 'shop', tint: null }, sleep: { base: 'shop', tint: '#b9a6dd' }, love: { base: 'puff', tint: null }, late: { base: 'puff', tint: '#7c86c8' },
  advice: { base: 'macaron', tint: null }, scary: { base: 'macaron', tint: '#c9a36a' }, chat: { base: 'crepe', tint: null }, study: { base: 'crepe', tint: '#6fb5d6' },
};
/** how far outward (away from My Hall) from a donut hall's centre its sweets building stands */
export const SWEETS_OUT = 20;

export type Hall = BowlSpec & { id: string; kind: HallKind; genre: VenusGenreId | null; cx: number; cz: number };
export const MY_HALL: Hall = { id: 'my', kind: 'my', genre: null, cx: 0, cz: 0, ...MY_BOWL };
/** 8 small halls on a ring, 45 degrees apart, the first one straight ahead (north, -z) of My Hall */
export const OSHI_HALLS: readonly Hall[] = VENUS_GENRES.map((g, i) => {
  const a = (i * Math.PI) / 4;
  return { id: `oshi-${g.id}`, kind: 'oshi' as const, genre: g.id, cx: Math.sin(a) * OSHI_RING_R, cz: -Math.cos(a) * OSHI_RING_R, ...OSHI_BOWL };
});
export const ALL_HALLS: readonly Hall[] = [MY_HALL, ...OSHI_HALLS];
export const hallById = (id: string | null): Hall | null => ALL_HALLS.find((h) => h.id === id) ?? null;

/** the board / walk numbers (tune in the lab, then freeze) */
export const MOVE = { cruise: 7, turnRate: 1.6, accel: 9, brake: 12, walk: 3, dismountSec: 0.8, lieSec: 1.2, riseSec: 1.0, boardBackSec: 0.6, arrive: 0.7, rimHyst: 1.5 } as const;
/** the lying place: a ring band on the slope, as a fraction of the way from the pedestal to the rim */
export const LIE = { band: [0.35, 0.75] as const, rest: 0.55 } as const;
export const START = { x: 0, z: 33.2, heading: Math.PI } as const;
/** the animal is drawn this tall (the plaza's hero is 2.9) */
export const RIDER_H = 2.2;
/** the lying camera (design section 5): yaw +-70 deg, pitch 15..75, never faster than 90 deg/s, FOV 60 */
export const LOOK = { yawMax: (70 * Math.PI) / 180, pitchMin: (15 * Math.PI) / 180, pitchMax: (75 * Math.PI) / 180, pitchRest: (38 * Math.PI) / 180, rateMax: Math.PI / 2, fov: 60, eye: 0.7 } as const;
export const ORBS = { max: 9, heights: [8, 13, 18] as const, dist: [20, 18, 16] as const, azimuth: [-0.36, 0, 0.36] as const, size: 1.3 } as const;

/**
 * My Hall growth: 8 stages by the works inside, the template thresholds 1-3-6-11-20-33-55-88 (additive: each stage keeps every piece before it). The booth is the MUSHROOM DJ booth (owner 2026-12-30, venusD2 bottom-right):
 * a cluster of big soft pastel mushrooms and cushions. Stage 0 = one tiny mushroom; each next stage adds ONE piece; stage 8 is the full cluster.
 */
export const GROWTH_PIECES = ['tiny', 'mainCap', 'turntables', 'micArm', 'speakerCap', 'knobCap', 'lilacCap', 'cushions', 'crown'] as const;
export type GrowthPiece = (typeof GROWTH_PIECES)[number];
/** which pieces exist at a stage 0..8 */
export const PIECES_AT: readonly (readonly GrowthPiece[])[] = GROWTH_PIECES.map((_, i) => GROWTH_PIECES.slice(0, i + 1));
/**
 * The HALL MUSHROOM HOUSE (owner 2026-12-30: the mushroom must have a door, be enterable and show the past works inside; it grows with the stages; it stands BEHIND the booth): an enterable house mushroom on a small terrace on the bowl's
 * far (north, -z) slope, its arched door facing the booth (+z). Growth is additive, one piece per stage, with the same thresholds as the booth.
 */
export const HOUSE = { x: 0, z: -12.5, /** the flat terrace under it (world units): flat inside padR, blends to the slope over blend */ padR: 4.2, blend: 6.5, /** the stem radius where the door stands */ stemR: 2.0, door: { x: 0, z: -10.2 }, doorStand: { x: 0, z: -9.5 }, doorR: 1.6, /** chosen design (2026-12-31): a curved stair with a brass rail climbs the right (+x) side of the stem to the door; the walk goes up its foot then two treads to the door. Stand-in waypoints until the GLB (venusT4) brings the real stair; the rider's y rises 0 -> stairRise over the last 2.6 units before the door (`houseLift` in bowl.ts; the GLB door sill is about 1.4 above the terrace; the flow itself is planar) */ stair: [{ x: 2.6, z: -8.3 }, { x: 1.2, z: -8.9 }] as readonly { x: number; z: number }[], stairRise: 0.5 } as const;
export const HOUSE_PIECES = ['bud', 'cap', 'door', 'windows', 'wideCap', 'annexL', 'annexR', 'antenna', 'balcony'] as const;
export type HousePiece = (typeof HOUSE_PIECES)[number];
export const HOUSE_AT: readonly (readonly HousePiece[])[] = HOUSE_PIECES.map((_, i) => HOUSE_PIECES.slice(0, i + 1));
/** the door is usable from stage 2 on (a bud and a small cap have no door yet) */
export const houseHasDoor = (stage: number): boolean => stage >= 2;
/** the inside (the archive of past programmes): a spiral shelf under the cap, newest at the bottom by the door */
export const ARCHIVE = { perTurn: 8, rise: 2.2, radius: 4.4, cap: 88, window: [3, 10] as const, roomR: 6.2 } as const;
export const stageOfWorks = (n: number): number => Math.min(8, GROWTH_THRESHOLDS.filter((t) => n >= t).length);
