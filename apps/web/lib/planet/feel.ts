import { OSHI_STEP } from './oshiRing';

/**
 * HOW EVERY PLANET FEELS (owner question 2027-01-02: same numbers on all planets, or a balance per planet?). Answer: SAME BODY FEEL, DIFFERENT CHARACTER.
 *   FEEL_SAME    what the member's hand and eye must find again on every planet (size of the animal on the phone, ride time, steering)
 *   PLANET_FEEL  what differs on purpose: roundness, camera, sky, speed of the bob
 * All numbers are SCALE-FREE. Worlds are drawn in different units, so a raw bend k or camera distance cannot be compared; the unit here is the ANIMAL = the seated animal's own height in that world (`animalUnit`).
 * The helpers turn a target into the numbers of one planet; they are first guesses. The running scene is the judge: scripts/planetfeel (build.mjs + measure.mjs). Pure data, no three.js.
 */
export type FeelPlanet = 'jupiter' | 'mercury' | 'saturn' | 'venus' | 'mars' | 'uranus' | 'neptune' | 'pluto';
export type Band = readonly [min: number, max: number];

export const FEEL_SAME = {
  /** the animal (without its mount) as a share of the phone's height, riding and standing at a place; 390 x 844. Jupiter 12.6 %, Mercury 11.5 % */
  animalShare: 0.12, animalBand: [0.108, 0.132] as Band,
  /** seconds from one oshi place to the next one */
  neighbourSec: [4.5, 6] as Band,
  /** rad / s, and seconds from standing to cruise speed: the one-thumb ride of the six newer planets */
  turnRate: 1.6, turnBand: [1.44, 1.76] as Band, fullSpeedSec: 0.86, fullSpeedBand: [0.77, 0.95] as Band,
  /** the ring never tighter than this many heights of the centre building (lib/planet/oshiRing.ts) */
  ringPerCentreH: 25 / 9,
} as const;

export type Feel = {
  /** one line for people */ mood: string;
  /** roundness: the planet's radius in animals (small = a toy planet). On Venus it counts only outside the flat core */ radiusAnimals: number; /** Venus: flat ground round the focus, in animals */ flatCoreAnimals?: number;
  /** the riding camera: vertical field of view, pitch below level, height over the ground in animals */ fov: number; pitchDeg: number; camHAnimals: number;
  /** share of the phone above the edge of the ground while riding */ sky: number;
  /** up and down of the ride itself (the mount's own flapping is extra), in animals */ bobAnimals: number;
  /** the older planets ride by holding the thumb down, far faster: the references, measured, not held to the same-feel band */ reference?: true;
};
/** measured in the running scenes (reference) or tuned there in three rounds of pictures (the others) */
export const PLANET_FEEL: Record<FeelPlanet, Feel> = {
  jupiter: { mood: 'the reference meadow', radiusAnimals: 21, fov: 38, pitchDeg: 32, camHAnimals: 7.7, sky: 0.32, bobAnimals: 0.055, reference: true },
  mercury: { mood: 'the reference sea', radiusAnimals: 23, fov: 38, pitchDeg: 33, camHAnimals: 8.4, sky: 0.29, bobAnimals: 0.06, reference: true },
  saturn: { mood: 'a giant: flattest, wide, fastest', radiusAnimals: 117, fov: 50, pitchDeg: 15, camHAnimals: 3.8, sky: 0.39, bobAnimals: 0 },
  venus: { mood: 'soft and lazy: a gentle edge, a big sky', radiusAnimals: 40, flatCoreAnimals: 10.5, fov: 47, pitchDeg: 19, camHAnimals: 6.3, sky: 0.42, bobAnimals: 0 },
  mars: { mood: 'a lively town seen from a little above', radiusAnimals: 46, fov: 54, pitchDeg: 25, camHAnimals: 5.4, sky: 0.41, bobAnimals: 0 },
  uranus: { mood: 'a toy planet, looking up at the balloons', radiusAnimals: 23, fov: 72, pitchDeg: 5, camHAnimals: 3.1, sky: 0.66, bobAnimals: 0 },
  neptune: { mood: 'floating: slow, soft bob, deep water', radiusAnimals: 75, fov: 38, pitchDeg: 18, camHAnimals: 7.6, sky: 0.5, bobAnimals: 0.115 },
  pluto: { mood: 'the smallest: round and close, short sight in snow', radiusAnimals: 25, fov: 64, pitchDeg: 17, camHAnimals: 4.4, sky: 0.56, bobAnimals: 0 },
};

/** the seated animal's height for a world that draws the animal `riderH` tall (measured 0.95) */
export const animalUnit = (riderH: number): number => riderH * 0.95;
/** bend k (y -= k d^2) for a planet radius given in animals, and back */
export const kOfRadius = (radiusAnimals: number, animal: number): number => 1 / (2 * radiusAnimals * animal);
export const radiusOfK = (k: number, animal: number): number => 1 / (2 * k * animal);
/** how far round the planet the oshi ring reaches (radians): the best single number for "how small does this planet look". Jupiter 0.55, Uranus 0.82, Pluto 0.99, Saturn 0.16 */
export const ringWrap = (k: number, ringR: number, flatCore = 0): number => 2 * k * Math.max(0, ringR - flatCore);
/** how far the ground has fallen at the ring, in heights of the centre building. Above 1 the centre building sinks below the edge when you stand at an oshi place */
export const dropPerCentreH = (k: number, ringR: number, centreH: number, flatCore = 0): number => (k * Math.max(0, ringR - flatCore) ** 2) / centreH;
/** camera distance (to the animal) that draws it at `share` of the picture's height; the scene comes out within about 15 %, then tune */
export const camDistOf = (animal: number, fov: number, share: number = FEEL_SAME.animalShare): number => animal / (2 * share * Math.tan((fov * Math.PI) / 360));
/** metres ridden from one place to its neighbour: the chord of the ring less the two places' own circles */
export const neighbourPath = (ringR: number, placeR: number): number => 2 * ringR * Math.sin(OSHI_STEP / 2) - 2 * placeR;
/** cruise speed for a ride of `sec` between neighbours; about 0.9 s goes into getting to speed and turning */
export const cruiseOf = (ringR: number, placeR: number, sec = 5): number => neighbourPath(ringR, placeR) / (sec - 0.9);
export const accelOf = (cruise: number): number => cruise / FEEL_SAME.fullSpeedSec;
export const inBand = (v: number, b: Band): boolean => v >= b[0] && v <= b[1];
