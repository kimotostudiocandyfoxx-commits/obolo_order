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

export type BowlSpec = { /** rim radius (the bowl ends here, slope zero) */ R: number; /** depth at the centre */ depth: number; /** the flat pedestal radius at the centre (the booth stands on it) */ pedestalR: number };
export const MY_BOWL: BowlSpec = { R: 22, depth: 3.6, pedestalR: 4.5 };
export const OSHI_BOWL: BowlSpec = { R: 10, depth: 1.8, pedestalR: 2.2 };
export const OSHI_RING_R = 52;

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
export const START = { x: 0, z: 34, heading: Math.PI } as const;
/** the animal is drawn this tall (the plaza's hero is 2.9) */
export const RIDER_H = 2.2;
/** the lying camera (design section 5): yaw +-70 deg, pitch 15..75, never faster than 90 deg/s, FOV 60 */
export const LOOK = { yawMax: (70 * Math.PI) / 180, pitchMin: (15 * Math.PI) / 180, pitchMax: (75 * Math.PI) / 180, pitchRest: (38 * Math.PI) / 180, rateMax: Math.PI / 2, fov: 60, eye: 0.7 } as const;
export const ORBS = { max: 9, heights: [8, 13, 18] as const, dist: [20, 18, 16] as const, azimuth: [-0.36, 0, 0.36] as const, size: 1.3 } as const;

/** My Hall growth: 8 stages by the works inside, the template thresholds 1-3-6-11-20-33-55-88 (additive: each stage keeps the pieces before it) */
export const GROWTH_PIECES = ['desk', 'deck', 'speaker1', 'speaker2', 'radioTop', 'tier1', 'antenna2', 'tier2', 'crown'] as const;
export type GrowthPiece = (typeof GROWTH_PIECES)[number];
/** which pieces exist at a stage 0..8 (stage 0 = the pedestal with one tiny tube radio) */
export const PIECES_AT: readonly (readonly GrowthPiece[])[] = [
  [],
  ['desk'],
  ['desk', 'deck', 'speaker1'],
  ['desk', 'deck', 'speaker1', 'speaker2'],
  ['desk', 'deck', 'speaker1', 'speaker2', 'radioTop'],
  ['desk', 'deck', 'speaker1', 'speaker2', 'radioTop', 'tier1'],
  ['desk', 'deck', 'speaker1', 'speaker2', 'radioTop', 'tier1', 'antenna2'],
  ['desk', 'deck', 'speaker1', 'speaker2', 'radioTop', 'tier1', 'antenna2', 'tier2'],
  ['desk', 'deck', 'speaker1', 'speaker2', 'radioTop', 'tier1', 'antenna2', 'tier2', 'crown'],
];
export const stageOfWorks = (n: number): number => Math.min(8, GROWTH_THRESHOLDS.filter((t) => n >= t).length);
