// ANIMAL V3 face table (design/spec/moon-core/ANIMAL-RIG.md "Rebuild v3"): every face part is placed from the ORIGINAL front / side art, in HEAD-WIDTH units (HW = width of the head at the eye line).
// Origin = face centre on the eye line; u = right (+x, screen right seen from the front), dy = DOWN from the eye line. Parts are mirrored L/R, never baked into the body texture.
// `node scripts/profileart/v3/measure-face.mjs <front.jpg>` prints the measured numbers (lens, mouth, swirl bboxes); entries below are those numbers divided by `hwPx`.
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';

export type FaceSpec = {
  /** art scale: px per model unit (front / side / back art share it: body 1.0 tall = feet to ear tip), eye line px and head width px at the eye line, centre x px */
  art: { pxPerUnit: number; feetY: number; eyeY: number; hw: number; cx: number };
  lens: { du: number; dy: number; r: number; rim: number; wire: number; /** gap in front of the face surface (HW) */ gap: number; /** outward turn of each lens (rad): the side art shows the lenses wrapping the face */ wrap: number };
  bridge: { dy: number; rise: number };
  temple: { outU: number; len: number; dy: number };
  mouth: { du: number; dy: number; w: number; h: number; stroke: number };
  swirl: { du: number; dy: number; r: number; stroke: number; turns: number };
  blush: { du: number; dy: number; r: number };
  /** the window the decal mesh covers (HW) */
  window: { u: number; top: number; bottom: number };
  /** true while the body is still the CURRENT mesh with its baked face (a flat fill hides it); false for the v3 bare-face body */ bench?: boolean;
  ink: string; gold: string; cream: string; fur: string;
};

/** PILOT: wolf, measured from a3d-refs/wolf-front.jpg (HW 462 px at eye line 405, centre x 499; lens centres 411 / 584 = ±0.187 HW, dark lens r 52 px, mouth bbox 66 x 18 px at (494, 480), swirls (348 / 647, 475) r 25 px). */
const WOLF: FaceSpec = {
  art: { pxPerUnit: 1394, feetY: 1471, eyeY: 405, hw: 462, cx: 499 },
  lens: { du: 0.1867, dy: 0.004, r: 0.118, rim: 0.13, wire: 0.0058, gap: 0.02, wrap: 0.25 },
  bridge: { dy: -0.026, rise: 0.02 },
  temple: { outU: 0.344, len: 0.17, dy: -0.012 },
  mouth: { du: -0.011, dy: 0.162, w: 0.143, h: 0.039, stroke: 0.011 },
  swirl: { du: 0.324, dy: 0.152, r: 0.054, stroke: 0.012, turns: 1.75 },
  blush: { du: 0.324, dy: 0.15, r: 0.075 },
  window: { u: 0.47, top: -0.16, bottom: 0.27 },
  bench: true,
  ink: '#6e3a2a', gold: '#dba35c', cream: '#fbefe0', fur: '#7f9ad0',
};
/** the other eight (dog, cat, rabbit, hamster, koala, deer, sheep, fox) start from the wolf numbers until their own measurement is approved; `measured: false` marks them for the acceptance sheet. */
const PLACEHOLDER = (a: ProfileAnimalId): FaceSpec & { measured: false } => ({ ...WOLF, measured: false, _a: a } as never);
export const FACE_TABLE: Record<ProfileAnimalId, FaceSpec & { measured?: boolean }> = {
  wolf: { ...WOLF, measured: true },
  dog: PLACEHOLDER('dog'), cat: PLACEHOLDER('cat'), rabbit: PLACEHOLDER('rabbit'), hamster: PLACEHOLDER('hamster'), koala: PLACEHOLDER('koala'), deer: PLACEHOLDER('deer'), sheep: PLACEHOLDER('sheep'), fox: PLACEHOLDER('fox'),
} as never;
export const V3_PILOT = new Set<string>(['wolf']);
export const animalV3On = (): boolean => typeof location !== 'undefined' && /[?&]animalv3=1(&|$)/.test(location.search);
