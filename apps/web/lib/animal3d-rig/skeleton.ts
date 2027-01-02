// The common skeleton of the 8 animals (ANIMAL-RIG.md). Same names / hierarchy everywhere; rest rotations are identity (world-aligned axes: +y up, +z forward, +x = the animal's LEFT).
// Keep in sync with scripts/profileart/rig/skeleton.mjs (a test compares the two).
export const BONE_DEFS = [
  ['root', null], ['hips', 'root'], ['spine', 'hips'], ['chest', 'spine'], ['neck', 'chest'], ['head', 'neck'],
  ['earL', 'head'], ['earR', 'head'],
  ['upperArmL', 'chest'], ['foreArmL', 'upperArmL'], ['handL', 'foreArmL'], ['upperArmR', 'chest'], ['foreArmR', 'upperArmR'], ['handR', 'foreArmR'],
  ['upperLegL', 'hips'], ['lowerLegL', 'upperLegL'], ['footL', 'lowerLegL'], ['upperLegR', 'hips'], ['lowerLegR', 'upperLegR'], ['footR', 'lowerLegR'],
  ['tail1', 'hips'], ['tail2', 'tail1'], ['tail3', 'tail2'],
  ['hemFL', 'hips'], ['hemFR', 'hips'], ['hemBL', 'hips'], ['hemBR', 'hips'],
] as const;
export type BoneName = (typeof BONE_DEFS)[number][0];
export const BONE_NAMES = BONE_DEFS.map((b) => b[0]) as BoneName[];
export const BONE_INDEX = Object.fromEntries(BONE_NAMES.map((n, i) => [n, i])) as Record<BoneName, number>;
export const NB = BONE_NAMES.length;
export type V3 = [number, number, number];
/** rest-pose geometry the gait needs (world, model space), measured from the skinned GLB's bones */
export type RigDims = {
  /** body midline x, hips joint */
  x0: number; hips: V3;
  /** leg of the +x (left) side: hip / knee / ankle joints, toe tip; the right leg is the mirror about x0 */
  hipL: V3; kneeL: V3; ankleL: V3; toeL: V3;
  L1: number; L2: number;
  /** ankle height above the ground at rest (sole = 0) */
  ankleY: number;
  /** per-animal gait character (skin.extras.gait of the GLB) */
  gait: GaitTune;
};
export type GaitTune = {
  /** arm swing scale (the sheep clasps its hands: ~0.15) and how much both arms move together (0 = opposite, 1 = same) */
  armSwing: number; armCouple: number;
  /** tail wag scale, ear flop scale */
  tail: number; ear: number;
  /** robe hem swing scale */
  hem: number;
  /** resting arm pose of an animal whose mesh has hanging arms but whose art does not (v3 sheep: hands clasped in front): upper arm x, y, z, forearm x, y, z (rad, left side; y and z mirrored on the right) */
  armPose?: number[];
};
export const DEFAULT_TUNE: GaitTune = { armSwing: 1, armCouple: 0, tail: 1, ear: 1, hem: 1 };

/** dims from the bones' world rest positions (name -> [x,y,z]) */
export function dimsFromRest(w: Record<string, V3>, tune: Partial<GaitTune> = {}): RigDims {
  const x0 = w.hips[0]; const d = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  return { x0, hips: w.hips, hipL: w.upperLegL, kneeL: w.lowerLegL, ankleL: w.footL, toeL: w.footLtip ?? [w.footL[0], 0, w.footL[2] + 0.1], L1: d(w.upperLegL, w.lowerLegL), L2: d(w.lowerLegL, w.footL), ankleY: w.footL[1], gait: { ...DEFAULT_TUNE, ...tune } };
}
